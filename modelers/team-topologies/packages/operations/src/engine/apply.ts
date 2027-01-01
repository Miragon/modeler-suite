/**
 * A batch of Team Topology operations on a topology (docs/local-designiq-phase-2.md,
 * 4.4): the model ops in their order, then the placement pass (place.ts), which
 * places what the batch added, moves what it moved, seats what it connected and
 * keeps every pair. An id never changes: a rename is a label, a retype a team's type.
 * No element changes its size but a platform that widens, a flow of change that goes on
 * reaching over the teams (flow-spans.ts), an interaction the batch connected and then
 * set to another mode, and, on lanes, what spans several of them (lane-batch.ts) and a team
 * that gets another place (teams-anew.ts).
 *
 * The connect rules hold for every op that could break them, not only for connect:
 * a `set` of an interaction's mode and a `retype` (service-rules.ts), and a `remove`
 * that would leave an interaction on teams it did not connect (removed-teams.ts).
 */
import { cut, joinWords, type ParsedOp, quoted } from "@miragon/modeler-operations";
import type { TeamType } from "@miragon/team-topologies-schema-model";

import type { Began } from "./arrangement.js";
import { BatchOp } from "./batch-op.js";
import type { TtDocument } from "./draft.js";
import { ElementWords } from "./element-words.js";
import { PairEnds } from "./ends.js";
import { KeyChanges } from "./key-changes.js";
import { LaneBatch } from "./lane-batch.js";
import { NAMED } from "./named.js";
import { NewElement } from "./new-element.js";
import { NewInteraction } from "./new-interaction.js";
import type { OfferedBatches } from "./offered-batches.js";
import { HINTS } from "./ops.js";
import { BatchParts } from "./parts.js";
import { Removal } from "./remove.js";
import type { BatchReport } from "./report.js";
import { ServedLanes } from "./served-lanes.js";
import { ServiceRules } from "./service-rules.js";
import { TeamsAnew } from "./teams-anew.js";

/** a batch that has run, and the lines of where it put things */
export interface DrawnBatch {
  readonly batch: TopologyBatch;
  readonly placed: readonly string[];
}

/** what a batch does otherwise than the ops and the drawing alone say */
export interface BatchWay {
  /** what the stream-aligned teams count as */
  readonly began?: Began;
  /** teams go under the end of a lane that they are to work with, not beside it */
  readonly isUnder?: boolean;
  /** the teams of another type now that get the place of one (teams-anew.ts) */
  readonly leaving?: "all" | ReadonlySet<string>;
  /** so does one that works with others beside the lanes alone and is to work with a lane */
  readonly isComing?: boolean;
}

export class TopologyBatch {
  readonly #parts: BatchParts;
  readonly #way: BatchWay;
  /** the stream-aligned teams drawn as lanes; undefined where they are columns */
  readonly #lanes: LaneBatch | undefined;
  /** what gets another place there */
  readonly #anew: TeamsAnew | undefined;
  #mayCome = false;
  #retyped: readonly string[] = [];
  /** whom the platforms served in columns */
  readonly #served: ServedLanes | undefined;

  /** `doc`: the batch's own, which it changes */
  constructor(doc: TtDocument, way: BatchWay = {}) {
    this.#way = way;
    this.#parts = new BatchParts(doc, way.began);
    if (this.#parts.draft.began !== "lanes") {
      this.#served = new ServedLanes(doc, new PairEnds(doc));
      return;
    }
    this.#lanes = new LaneBatch(this.#parts, way.isUnder);
    this.#anew = new TeamsAnew(this.#parts, this.#lanes);
  }

  /** whether the ops add and connect alone, which ends nothing */
  static #areMore(ops: readonly ParsedOp[]): boolean {
    return ops.every(({ verb }) => ["add", "connect", "title"].includes(verb));
  }

  /** the topology as the batch leaves it */
  get doc(): TtDocument {
    return this.#parts.draft.doc;
  }

  /** whether the topology had its stream-aligned teams as lanes */
  get areLanes(): boolean {
    return this.#lanes !== undefined;
  }

  /** whether a team went beside a lane that could go under the end of that */
  get mayGoUnder(): boolean {
    return this.#lanes?.mayGoUnder === true;
  }

  /** whether one that works with others beside the lanes alone is to work with a lane */
  get mayCome(): boolean {
    return this.#mayCome;
  }

  /** the teams that have another type after the ops, in the order in which they get another place */
  get retyped(): readonly string[] {
    return this.#retyped;
  }

  /** what the ops did */
  get report(): BatchReport["result"] {
    const { result } = this.#parts.report;
    return {
      ...result,
      created: this.#eachOnce(result.created),
      changed: this.#eachOnce(result.changed),
      removed: this.#eachOnce(result.removed),
      notes: this.#eachOnce(result.notes),
    };
  }

  /** the ops in their order, then the placement; answers the lines of what that did; `offered`: the batches a refusal may offer */
  run(ops: readonly ParsedOp[], offered?: OfferedBatches): string[] {
    for (const parsed of ops) this.#run(parsed.verb, new BatchOp(parsed));
    const { draft, connections, requests, removedTeams, report } = this.#parts;
    this.#retyped = this.#anew?.retyped ?? [];
    this.#anew?.placeRetyped((id) => this.#isLeaving(id));
    this.#mayCome = (this.#anew?.comers.length ?? 0) > 0;
    if (this.#way.isComing) this.#anew?.placeComers(ops);
    this.#lanes?.run(offered);
    this.#anew?.check();
    removedTeams.check(draft, connections);
    const seated = requests.run(draft, connections, offered);
    const placed = this.#anew?.turned(seated) ?? seated;
    const drawn = this.#lanes?.lines() ?? [];
    const notes = this.#lanes?.check(TopologyBatch.#areMore(ops)) ?? this.#stackedLines();
    for (const line of [...notes, ...(this.#anew?.linesOfStaying() ?? [])]) report.note(line);
    return this.#eachOnce([...drawn, ...placed]);
  }

  /** what no interaction of columns says: teams that stand over one which a platform serves */
  #stackedLines(): string[] {
    const { draft, report } = this.#parts;
    const { doc } = draft;
    const isRemoved = (id: string): boolean => report.hasRemoved(id);
    const drawn = new ServedLanes(doc, new PairEnds(doc));
    return this.#served?.linesOfStacked(drawn, isRemoved, NAMED) ?? [];
  }

  /** an op sent twice says the same again: the last stays, as what came between may have undone the first; columns say every line */
  #eachOnce(lines: readonly string[]): string[] {
    return this.#lanes === undefined ? [...lines] : [...new Set(lines.toReversed())].reverse();
  }

  #run(verb: string, op: BatchOp): void {
    switch (verb) {
      case "add":
        new NewElement(this.#parts, op).run();
        break;
      case "connect":
        new NewInteraction(this.#parts, op).run();
        break;
      case "set":
        new KeyChanges(this.#parts, op).run();
        break;
      case "retype":
        this.#retype(op);
        break;
      case "move":
        this.#move(op);
        break;
      case "remove":
        new Removal(this.#parts, op).run();
        break;
      case "title":
        this.#title(op);
        break;
    }
  }

  #isLeaving(id: string): boolean {
    const { leaving } = this.#way;
    return this.areLanes && (leaving === "all" || leaving?.has(id) === true);
  }

  #retype(op: BatchOp): void {
    const { draft, refs, report, connections } = this.#parts;
    const element = refs.element(op.value.id as string, op);
    const { id } = element.shape;
    if (element.kind !== "team") {
      const instead = element.kind === "interaction" ? " (set changes an interaction's mode)" : "";
      throw op.usage(
        `${cut(id)} is ${new ElementWords(element).aKind}; retype takes a team${instead}`,
        [id],
      );
    }
    const team = element.shape;
    const was = team.type;
    const type = op.value.kind as TeamType;
    if (type === was) return;
    if (type === "platform" && !this.#isLeaving(id))
      new ServiceRules(draft, connections).checkPlatform(id, op);
    team.type = type;
    report.changed(id, `team ${cut(id)}: ${was} -> ${type}`);
    this.#anew?.retype(id, was, op);
  }

  #move(op: BatchOp): void {
    const { refs, requests } = this.#parts;
    const hint = refs.anchor(op);
    if (hint === undefined)
      throw op.usage(`move names where, with one of ${joinWords(HINTS, "or")}`);
    const ids = (op.value.ids as string[]).map((ref) => refs.element(ref, op).shape.id);
    requests.add({ kind: "move", ids, op: op.at.op, hint });
  }

  #title(op: BatchOp): void {
    const title = op.value.name as string;
    if (this.#parts.draft.setTitle(title))
      this.#parts.report.changedTopology(`title ${quoted(title)}`);
  }
}
