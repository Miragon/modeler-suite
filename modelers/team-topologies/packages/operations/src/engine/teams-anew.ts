/**
 * The teams that a batch gives another place on lanes, as if it removed each and added it again,
 * with the interactions and the notes it had: a lane that it makes another team, which would part
 * its stack otherwise, a team beside the lanes that it makes one, and one that works with others
 * beside the lanes alone and is to work with a lane now. Each comes in at the size of its type,
 * beside the lanes that it works with, under them as a platform, or into their stack.
 */
import { cut, type ParsedOp } from "@miragon/modeler-operations";
import { facing } from "@miragon/team-topologies-schema-model/interactions";
import type { TeamNode, TeamType } from "@miragon/team-topologies-schema-model";

import { TeamArrangement } from "./arrangement.js";
import { BatchOp } from "./batch-op.js";
import { Box } from "./box.js";
import type { Pair } from "./ends.js";
import type { LaneBatch } from "./lane-batch.js";
import { NotesOn } from "./notes-on.js";
import type { BatchParts } from "./parts.js";
import { Rehinting } from "./rehinting.js";
import type { Anchor, ConnectRequest, PlaceRequest } from "./requests.js";
import { ServiceRules } from "./service-rules.js";

const NO_PLACE = "this batch leaves no other place for all its interactions";

/** an interaction that the topology had on the team, its provider first where it is a service */
interface Kept {
  readonly id: string;
  readonly ends: Pair;
}

/** a team of another type than it was, by the last op that changed that */
interface Retyped {
  readonly was: TeamType;
  readonly op: BatchOp;
}

/** a team beside the lanes, and the op that has it work with one of them */
interface Comer {
  readonly id: string;
  readonly op: number;
}

export class TeamsAnew {
  readonly #parts: BatchParts;
  readonly #lanes: LaneBatch;
  #before: ReturnType<LaneBatch["before"]> | undefined;
  readonly #retyped = new Map<string, Retyped>();
  /** those of them that wait for their turn: lanes still, where they were some */
  readonly #waiting = new Set<string>();
  /** those that stay where they stand, and why; `x`: where that is */
  readonly #staying = new Map<string, { readonly why: string; readonly x: number }>();
  /** the triangles that stay for the other lanes as one leaves, by the op of that */
  readonly #behind = new Map<string, BatchOp>();
  /** the two teams of each interaction that went along, in the order in which those stood */
  readonly #stood = new Map<string, Pair>();

  constructor(parts: BatchParts, lanes: LaneBatch) {
    this.#parts = parts;
    this.#lanes = lanes;
  }

  /** the teams of another type than they were, those first that go first */
  get retyped(): readonly string[] {
    return this.#inOrder().map(([id]) => id);
  }

  /** an op changed the type of a team */
  retype(id: string, was: TeamType, op: BatchOp): void {
    this.#retyped.set(id, { was: this.#retyped.get(id)?.was ?? was, op });
  }

  /**
   * Once the ops are read, as one after the retype may say more of the team: gives those of
   * another type their place, the lanes first, top to bottom; `isLeaving`: of a team, else it stays
   */
  placeRetyped(isLeaving: (id: string) => boolean): void {
    const { draft, connections, requests } = this.#parts;
    const all = this.#inOrder();
    for (const [id] of all) this.#waiting.add(id);
    for (const [id, { was, op }] of all) {
      this.#waiting.delete(id);
      const team = this.#team(id);
      const isToGo = this.#isToGo(id, was);
      const rehinted = isToGo ? this.#rehinted(id) : undefined;
      const why = isToGo ? this.#whyStill(id, rehinted !== undefined) : undefined;
      const isGoing = isToGo && isLeaving(id) && why === undefined;
      const kept = isGoing ? this.#kept(id, op) : undefined;
      if (kept !== undefined) {
        requests.replace(rehinted!);
        this.#leave(team, kept, op, this.#beyond(team, kept));
      } else {
        const { x } = team.position;
        // a platform stands in the stack as it is
        if (isToGo && was !== "platform")
          this.#staying.set(id, { why: TeamsAnew.#stays(was, why), x });
        // the triangle under a lane that leaves goes on to the next one
        if (isLeaving(id) && team.type === "platform")
          new ServiceRules(draft, connections).checkPlatform(id, op);
      }
    }
  }

  /** the teams beside the lanes that work with others there alone, and that a connect has work with a lane */
  get comers(): readonly Comer[] {
    return this.#parts.requests.all.flatMap((r) => {
      if (r.kind !== "connect" || r.verb !== undefined) return [];
      const [a, b] = r.ends;
      if (this.#isComer(a, b)) return [{ id: a, op: r.op }];
      return this.#isComer(b, a) ? [{ id: b, op: r.op }] : [];
    });
  }

  /** gives these their place at the lanes that they are to work with */
  placeComers(ops: readonly ParsedOp[]): void {
    for (const { id, op } of this.comers) {
      const by = new BatchOp(ops[op]!);
      const kept = this.#kept(id, by);
      if (kept !== undefined) this.#leave(this.#team(id), kept, by);
    }
  }

  /** refuses what ends the service of a platform: no other lane took its triangle */
  check(): void {
    const { draft } = this.#parts;
    for (const [id, op] of this.#behind) {
      if (draft.elements.has(id)) continue;
      const what = `${cut(id)} would be on no lane any more; leave this ${op.at.verb} out`;
      throw op.refusal("pair-broken", what, "model", { ids: [id] });
    }
  }

  /**
   * An interaction whose teams stand the other way round now, or that went on to another lane,
   * reads as another one: the report says so, in place of the line of `placed` for it.
   */
  turned(placed: readonly string[]): string[] {
    const { draft, report } = this.#parts;
    const said = new Set<string>();
    for (const [id, [a, b]] of this.#stood) {
      if (!draft.isAnew(id)) continue;
      const [first, second] = this.#standing(id);
      if (first === a && second === b) continue;
      const line = `seated ${cut(id)} on ${cut(first)} and ${cut(second)}`;
      report.changed(id, `re-${line}`);
      said.add(line);
    }
    return placed.filter((line) => !said.has(line));
  }

  /** the two teams that an interaction which went along is seated on, as they stand */
  #standing(id: string): Pair {
    const isOf = (r: PlaceRequest): r is ConnectRequest => r.kind === "connect" && r.id === id;
    const [a, b] = this.#parts.requests.all.find(isOf)!.ends;
    const isTurned = facing(Box.of(this.#team(a)), Box.of(this.#team(b)))?.aFirst === false;
    return isTurned ? [b, a] : [a, b];
  }

  /** a line for each that stays where it stands, though its type has another place; one that a move or a connect takes elsewhere has its own */
  linesOfStaying(): string[] {
    const { requests } = this.#parts;
    const isMoved = (id: string, x: number): boolean =>
      this.#team(id).position.x !== x ||
      requests.all.some((r) => r.kind === "move" && r.ids.includes(id));
    return [...this.#staying].flatMap(([id, { why, x }]) =>
      isMoved(id, x) ? [] : [`${cut(id)} ${why}`],
    );
  }

  /** why a team has to stay, whatever its interactions */
  #whyStill(id: string, isRehinted: boolean): string | undefined {
    if (this.#isNested(id)) return "a team is drawn around it or in it";
    return isRehinted ? undefined : "this batch puts another lane next to it there";
  }

  static #stays(was: TeamType, why: string | undefined): string {
    if (was === "stream-aligned") return `stays in its stack, as ${why ?? NO_PLACE}`;
    return why === undefined
      ? `stays beside the lanes, as ${NO_PLACE}`
      : `stays where it stands, as ${why}`;
  }

  /** the lanes first, top to bottom: what leaves the stack is out of the way of what joins it, in whatever order the ops are */
  #inOrder(): [string, Retyped][] {
    const { draft } = this.#parts;
    const rank = ({ was }: Retyped): number => (was === "stream-aligned" ? 0 : 1);
    return [...this.#retyped]
      .filter(
        ([id, { was }]) => !draft.fresh.has(id) && ![undefined, was].includes(draft.typeOf(id)),
      )
      .sort(
        ([a, one], [b, other]) =>
          rank(one) - rank(other) ||
          this.#team(a).position.y - this.#team(b).position.y ||
          (a < b ? -1 : 1),
      );
  }

  /** whether the type it has now stands elsewhere: a lane in a stack with others, or a team that is one now, but for a platform that serves one */
  #isToGo(id: string, was: TeamType): boolean {
    if (was === "stream-aligned") return this.#stackOf(id).length > 1 && !this.#isUnderAll(id);
    const { draft, connections } = this.#parts;
    const provides = connections.on(id).some((on) => connections.before.get(on)?.provider === id);
    const isEnded = connections.ended.some(([provider]) => provider === id);
    // the ops may have removed the lane that its triangle was on
    const isServing = provides || (!isEnded && this.#stacks.served.lanesOf(id).size > 0);
    return draft.typeOf(id) === "stream-aligned" && !(TeamArrangement.isRow(was) && isServing);
  }

  /** whether a platform now stands where one belongs: it was the lowest lane, and serves one over it, as nobody does it */
  #isUnderAll(id: string): boolean {
    const { draft, connections } = this.#parts;
    if (draft.typeOf(id) !== "platform" || this.#stackOf(id).at(-1) !== id) return false;
    const providers = connections.on(id).map((on) => connections.before.get(on)?.provider);
    const named = providers.filter((provider) => provider !== undefined);
    return named.length > 0 && named.every((provider) => provider === id);
  }

  #isComer(id: string, lane: string): boolean {
    const { draft, connections } = this.#parts;
    const isRow = (team: string): boolean => TeamArrangement.isRow(draft.typeOf(team));
    if (draft.typeOf(lane) !== "stream-aligned" || isRow(id) || draft.fresh.has(id)) return false;
    const partners = connections
      .on(id)
      .flatMap((on) => connections.before.get(on)?.between ?? [])
      .filter((team) => team !== id);
    if (partners.length === 0 || partners.some(isRow)) return false;
    return !this.#isNested(id);
  }

  /** the requests with what goes above or below a lane that leaves next to another one of its stack; undefined where one cannot */
  #rehinted(id: string): readonly PlaceRequest[] | undefined {
    const { draft, requests } = this.#parts;
    const { served } = this.#stacks;
    const rows = this.#stackOf(id).map((lane) => ({ id: lane, isServed: served.isServed(lane) }));
    const rehinting = new Rehinting(id, rows);
    const isLane = (team: string): boolean => draft.typeOf(team) === "stream-aligned";
    const others = requests.all.map((r) =>
      rehinting.of(r, (placing) => Rehinting.idsOf(placing).every(isLane)),
    );
    return rehinting.isLost ? undefined : others;
  }

  /** takes a team away from its place, and adds it with what it had; `hint`: where */
  #leave(team: TeamNode, kept: readonly Kept[], by: BatchOp, hint?: Anchor): void {
    const { op } = by.at;
    const verb = by.at.verb === "retype" ? by.at.verb : undefined;
    const { draft, connections, requests, removedTeams, report } = this.#parts;
    const { id } = team;
    draft.comeAnew(team);
    removedTeams.add(id, by);
    const notes = new NotesOn(draft, report);
    const along = kept.filter((one) => this.#isBelow(one, id)).map(({ ends }) => ends[0]);
    const on = [id, ...kept.map((one) => one.id), ...along].flatMap((noted) => notes.on(noted));
    for (const note of on.toReversed()) {
      draft.comeAnew(note);
      requests.addFirst({ kind: "add", id: note.id, op });
    }
    // what a `set` asks for one of them is asked here
    requests.drop((r) => r.kind === "connect" && kept.some((one) => one.id === r.id));
    for (const interaction of kept.toReversed()) {
      draft.comeAnew(draft.interaction(interaction.id));
      connections.forget(interaction.id);
      connections.made(interaction.id, interaction.ends);
      requests.addFirst({ kind: "connect", ...(verb && { verb }), op, ...interaction });
    }
    for (const provider of along) {
      const below = { side: "below", anchor: id } as const;
      requests.addFirst({
        kind: "move",
        verb: verb ?? "connect",
        ids: [provider],
        op,
        hint: below,
      });
    }
    requests.addFirst({ kind: "add", id, op, ...(hint ? { hint } : {}) });
  }

  /** the place of a team that is to work with none but those that stood at its own side alone: beyond the first of these */
  #beyond({ id, position }: TeamNode, kept: readonly Kept[]): Anchor | undefined {
    const { draft, connections, requests } = this.#parts;
    const isRow = (team: string): boolean => TeamArrangement.isRow(draft.typeOf(team));
    const isNew = ({ id: on }: ConnectRequest): boolean => !kept.some((one) => one.id === on);
    if (requests.all.some((r) => r.kind === "connect" && r.ends.includes(id) && isNew(r)))
      return undefined;
    const partners = kept
      .filter((one) => !this.#isBelow(one, id))
      .map(({ ends }) => ends.find((end) => end !== id)!);
    const worksElsewhere = (team: string): boolean =>
      isRow(team) || connections.on(team).length > 1;
    const [anchor] = partners;
    if (isRow(id) || anchor === undefined || partners.some(worksElsewhere)) return undefined;
    const side = this.#team(anchor).position.x < position.x ? "leftOf" : "rightOf";
    return { side, anchor };
  }

  /** whether a team that serves the one that leaves, and worked with nobody else, goes below that */
  #isBelow({ id, ends: [provider] }: Kept, team: string): boolean {
    const { draft, connections } = this.#parts;
    const isService = draft.interaction(id).mode === "x-as-a-service" && provider !== team;
    const areAside = [provider, team].every((end) => !TeamArrangement.isRow(draft.typeOf(end)));
    const had = connections.on(provider).filter((on) => connections.before.has(on));
    return isService && areAside && had.length === 1;
  }

  /** undefined where one cannot be drawn anew: a service that reads as none, or one without its other team */
  #kept(team: string, by: BatchOp): readonly Kept[] | undefined {
    const { draft, connections, requests } = this.#parts;
    const kept: Kept[] = [];
    for (const id of connections.on(team)) {
      const { between, provider } = connections.before.get(id) ?? {};
      if (between === undefined) {
        // a `set` connected it anew; one that the batch added says itself where it goes
        const isSet = (r: PlaceRequest): r is ConnectRequest =>
          r.kind === "connect" && r.id === id && r.verb === "set";
        const set = requests.all.find(isSet);
        if (set !== undefined) kept.push({ id, ends: set.ends });
        continue;
      }
      const isService = draft.interaction(id).mode === "x-as-a-service";
      if (isService && provider === undefined) return undefined;
      // the triangle on a lane that the batch removed goes on to the next one
      if (between.some((end) => !draft.elements.has(end))) return undefined;
      // the triangle of a platform stands for all lanes over it, and stays with the others
      if (isService && provider !== team && this.#servesOver(provider!, team)) {
        this.#behind.set(id, by);
        continue;
      }
      this.#stood.set(id, between);
      const [first, second] = between;
      kept.push({ id, ends: isService && provider === second ? [second, first] : between });
    }
    return kept;
  }

  /** whether a platform serves lanes over one through the interaction with that, which are lanes still */
  #servesOver(provider: string, team: string): boolean {
    const { drawn, served } = this.#stacks;
    if (!drawn.isLane(team) || this.#parts.draft.typeOf(provider) !== "platform") return false;
    const { lanes } = drawn.of(team);
    const isServed = (lane: string): boolean =>
      served.lanesOf(provider).has(lane) && !served.isDirect(provider, lane);
    return lanes
      .slice(0, lanes.indexOf(team))
      .some((lane) => isServed(lane) && this.#left(lane).length > 0);
  }

  /** of the stack a team stood in, top to bottom, itself and those that are lanes still; none for one that was no lane */
  #stackOf(id: string): readonly string[] {
    const { drawn } = this.#stacks;
    if (!drawn.isLane(id)) return [];
    return drawn.of(id).lanes.flatMap((lane) => (lane === id ? [lane] : this.#left(lane)));
  }

  /** what the batch leaves of a lane that stood in a stack: those drawn in a grouping that it removes are lanes there now */
  #left(lane: string): readonly string[] {
    const { draft } = this.#parts;
    const isStill = (id: string): boolean =>
      this.#waiting.has(id) || draft.typeOf(id) === "stream-aligned";
    return isStill(lane) ? [lane] : this.#stacks.drawn.inside(lane).filter(isStill);
  }

  #isNested(id: string): boolean {
    const { drawn } = this.#stacks;
    const { elements } = this.#parts.draft;
    return drawn
      .in(drawn.box(id))
      .some((other) => other !== id && drawn.has(other) && elements.has(other));
  }

  /** the stacks before the batch, and whom the platforms served: most batches never ask */
  get #stacks(): ReturnType<LaneBatch["before"]> {
    this.#before ??= this.#lanes.before();
    return this.#before;
  }

  #team(id: string): TeamNode {
    return this.#parts.draft.elements.get(id)!.shape as TeamNode;
  }
}
