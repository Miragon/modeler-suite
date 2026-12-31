/**
 * What the ops of a batch ask of the lanes, read off the requests they left to the
 * placement: whom a platform is to serve, the lanes that come in or go next to another, and
 * the teams that work with them. What it does not name is the placement pass's alone.
 */
import type { TeamType } from "@miragon/team-topologies-schema-model";
import type { InteractionEnds } from "@miragon/team-topologies-schema-model/interactions";

import { TeamArrangement } from "./arrangement.js";
import type { Pair } from "./ends.js";
import type { LaneLink } from "./lane-chains.js";
import { ListsByKey } from "./lists-by-key.js";
import type { AddRequest, Anchor, ConnectRequest, MoveRequest, PlaceRequest } from "./requests.js";
import type { TopologyDraft } from "./topology-draft.js";

/** a team the batch adds, where a hint puts it, and what asked for that */
export interface NewTeam {
  readonly id: string;
  readonly hint: Anchor | undefined;
  readonly request: AddRequest | MoveRequest;
}

/** a team that a connect of the batch has work with a lane or a platform, from beside it or as a service from below or above */
export interface AtRow {
  readonly team: string;
  readonly row: string;
  readonly request: ConnectRequest;
}

/** a lane that a connect of the batch names with a platform */
export interface Partner {
  readonly lane: string;
  readonly request: ConnectRequest;
}

/** a pair of lanes that a connect of the batch has work together */
interface LanePair extends LaneLink {
  readonly id: string;
  readonly request: ConnectRequest;
}

export class LaneAsks {
  readonly #services = new Map<string, ConnectRequest[]>();
  readonly #lanes: NewTeam[] = [];
  #platforms: NewTeam[] = [];
  readonly #others = new Map<string, NewTeam>();
  readonly #pairs: LanePair[] = [];
  readonly #under: AtRow[] = [];
  readonly #beside: AtRow[] = [];
  readonly #mates: ConnectRequest[] = [];
  readonly #over: AtRow[] = [];
  /** the platforms that work together by its connects, each with the other */
  readonly #platformPairs = new ListsByKey<string>();
  readonly #workingWith = new ListsByKey<Partner>();
  readonly #partners = new ListsByKey<Partner>();
  readonly #moves: MoveRequest[] = [];
  readonly #leaving = new Set<string>();
  readonly #joining = new Set<string>();
  readonly #arriving = new Set<string>();
  /** the connects that have a platform serve a lane, by the platform, in the ops' order */
  readonly services: ReadonlyMap<string, readonly ConnectRequest[]> = this.#services;
  /** the lanes the batch adds, in the ops' order */
  readonly lanes: readonly NewTeam[] = this.#lanes;
  /** what else it adds, by id */
  readonly others: ReadonlyMap<string, NewTeam> = this.#others;
  /** the pairs of lanes it connects */
  readonly pairs: readonly LanePair[] = this.#pairs;
  /** the other teams it has serve a lane, and those it has stand beside a lane or a platform */
  readonly under: readonly AtRow[] = this.#under;
  readonly beside: readonly AtRow[] = this.#beside;
  /** those of its connects that have two other teams work together */
  readonly mates: readonly ConnectRequest[] = this.#mates;
  /** the other teams that it has a platform serve */
  readonly over: readonly AtRow[] = this.#over;
  /** the lanes that it has work with a platform, other than as one that this serves, and all that it names with one, by the platform */
  readonly workingWith: Pick<ListsByKey<Partner>, "all" | "of"> = this.#workingWith;
  readonly partners: Pick<ListsByKey<Partner>, "all" | "of"> = this.#partners;
  /** the moves of lanes it had above or below something */
  readonly moves: readonly MoveRequest[] = this.#moves;
  /** the lanes that it has go elsewhere, with what it has go along, and those that it has go into another stack */
  readonly leaving: ReadonlySet<string> = this.#leaving;
  readonly joining: ReadonlySet<string> = this.#joining;
  readonly #draft: TopologyDraft;
  /** the teams that an interaction which the ops left connects */
  readonly #tied: ReadonlySet<string>;

  /** whether an op has a platform serve some lane: then it speaks for the lanes that none names too */
  readonly namesServed: boolean;

  /** `confirmed`: the pairs of connects that found their interaction there; `still`: what the interactions connect that the ops left */
  constructor(
    draft: TopologyDraft,
    requests: readonly PlaceRequest[],
    confirmed: readonly Pair[],
    still: ReadonlyMap<string, InteractionEnds>,
  ) {
    this.#draft = draft;
    this.#tied = new Set([...still.values()].flatMap(({ between = [] }) => between));
    const hints = LaneAsks.#hints(requests);
    for (const request of requests)
      if (request.kind === "connect") this.#connect(request);
      else if (request.kind === "move") this.#move(request);
      else this.#add(request, hints.get(request.id));
    this.namesServed = this.services.size > 0 || confirmed.some((pair) => this.#isServed(pair));
  }

  #isServed([provider, lane]: Pair): boolean {
    return this.typeOf(provider) === "platform" && this.typeOf(lane) === "stream-aligned";
  }

  /** whether a connect has the platform serve the lane */
  serves(platform: string, lane: string): boolean {
    return this.services.get(platform)?.some(({ ends }) => ends[1] === lane) === true;
  }

  /** the lanes that a hint or a move puts right over a platform */
  lanesOver(platform: string): string[] {
    const isOver = (hint?: Anchor): boolean => hint?.side === "above" && hint.anchor === platform;
    const lanes = this.lanes.filter(({ hint }) => isOver(hint)).map(({ id }) => id);
    return [...lanes, ...this.moves.flatMap(({ ids, hint }) => (isOver(hint) ? ids : []))];
  }

  /** a move takes lanes out of their stack, and what it names with them */
  leave(ids: readonly string[]): void {
    for (const id of ids) this.#leaving.add(id);
  }

  /** a move takes the lanes into another stack */
  join(lanes: readonly string[]): void {
    for (const id of lanes) this.#joining.add(id);
  }

  /** the only op that has lanes stand in another order, undefined where several do or none does */
  get onlyReorder(): MoveRequest | ConnectRequest | undefined {
    const ops = [...this.#moves, ...this.#pairs.map(({ request }) => request)];
    return ops.length === 1 ? ops[0] : undefined;
  }

  /** whether a team that is no lane and no platform works with nobody, and is to work with none: it makes room */
  isIdle(team: string): boolean {
    const isRow = TeamArrangement.isRow(this.typeOf(team));
    return !isRow && !this.isNew(team) && !this.#tied.has(team) && this.#named(team).length === 0;
  }

  /** whether a connect with a lane or a platform is all that the batch has the team work with */
  isAlone(team: string): boolean {
    return this.#named(team).length === 1;
  }

  /** the platform right below which one that the batch adds has its place: it works with that, serves no lane and works with none over that */
  overNew(platform: string): string | undefined {
    if (!this.isNew(platform) || this.services.has(platform)) return undefined;
    const { hint } = this.#platforms.find(({ id }) => id === platform) ?? {};
    const [on, ...others] = this.#platformPairs.of(platform);
    const isBelow = hint === undefined || (hint.side === "below" && hint.anchor === on);
    if (on === undefined || others.length > 0 || !isBelow) return undefined;
    const isOver = this.workingWith.of(platform).some(({ lane }) => this.serves(on, lane));
    return isOver || (this.isNew(on) && !this.services.has(on)) ? undefined : on;
  }

  /** the connects of a team with lanes and platforms */
  #named(team: string): AtRow[] {
    return [...this.#under, ...this.#beside, ...this.#over].filter((at) => at.team === team);
  }

  /** the platforms it adds, and those that work with nobody and that it moves below a lane */
  get platforms(): readonly NewTeam[] {
    return this.#platforms;
  }

  /** whether the batch adds the element */
  isNew(id: string): boolean {
    return this.#draft.fresh.has(id);
  }

  /** whether it is to come in: one that the batch adds, or a platform that a move takes below a lane */
  isArriving(id: string): boolean {
    return this.isNew(id) || this.#arriving.has(id);
  }

  /** a platform of the topology comes in as a new one does */
  arrive(platform: string): void {
    this.#arriving.add(platform);
  }

  /** the placement pass moves the platform, or finds it there */
  stay(platform: string): void {
    this.#arriving.delete(platform);
    this.#platforms = this.#platforms.filter(({ id }) => id !== platform);
  }

  /** a new platform that only works with lanes stands beside these, as a team that is no lane does */
  seatBeside(platform: string): void {
    this.#others.set(
      platform,
      this.#platforms.find(({ id }) => id === platform)!,
    );
    this.#partners.take(platform);
    for (const { lane, request } of this.#workingWith.take(platform))
      this.#beside.push({ team: platform, row: lane, request });
    this.stay(platform);
  }

  typeOf(id: string): TeamType | undefined {
    return this.#draft.typeOf(id);
  }

  isFlow(id: string): boolean {
    return this.#draft.elements.get(id)?.kind === "flow";
  }

  /** where the last op that says so puts each element on its own: a move of what the batch added is where it goes */
  static #hints(requests: readonly PlaceRequest[]): ReadonlyMap<string, Anchor> {
    const hints = new Map<string, Anchor>();
    for (const r of requests) {
      if (r.kind === "connect" || r.hint === undefined) continue;
      let { hint } = r;
      for (const id of r.kind === "add" ? [r.id] : r.ids) {
        hints.set(id, hint);
        // of two that name each other the later one goes by its hint
        if (hints.get(hint.anchor)?.anchor === id) hints.delete(hint.anchor);
        // several stand in their order: the next one below this one
        if (hint.side === "below") hint = { ...hint, anchor: id };
      }
    }
    return hints;
  }

  #add(request: AddRequest, hint: Anchor | undefined): void {
    const { id } = request;
    const type = this.typeOf(id);
    const team = { id, hint, request };
    if (type === "stream-aligned") this.#lanes.push(team);
    else if (type === "platform") this.#platforms.push(team);
    else this.#others.set(id, team);
  }

  #move(request: MoveRequest): void {
    const { ids, hint } = request;
    const lanes = ids.filter((id) => this.typeOf(id) === "stream-aligned");
    const isInLine =
      lanes.length === ids.length && (hint.side === "above" || hint.side === "below");
    // a new one goes there by its hint
    const standing = ids.filter((id) => !this.isNew(id));
    if (isInLine) this.#moves.push({ ...request, ids: standing });
    // what goes with lanes stays with them
    else if (lanes.length > 0) this.leave(standing);
    else if (hint.side === "below" && this.typeOf(hint.anchor) === "stream-aligned")
      for (const id of standing) this.#arrive({ id, hint, request });
  }

  /** a platform that works with nobody comes in below a lane as a new one does */
  #arrive(team: NewTeam): void {
    if (this.typeOf(team.id) !== "platform" || this.#tied.has(team.id)) return;
    this.#platforms.push(team);
    this.arrive(team.id);
  }

  #connect(request: ConnectRequest): void {
    const { ends } = request;
    const [p, q] = ends;
    const isService = this.#draft.interaction(request.id).mode === "x-as-a-service";
    const [first, second] = [this.typeOf(p), this.typeOf(q)];
    if (first === "stream-aligned" && second === "stream-aligned")
      this.#pairs.push({ id: request.id, ends, isService, request });
    else if (isService) this.#serve(request);
    else if (TeamArrangement.isRow(first) !== TeamArrangement.isRow(second)) {
      const [team, row] = TeamArrangement.isRow(second) ? [p, q] : [q, p];
      this.#beside.push({ team, row, request });
    } else if (!TeamArrangement.isRow(first)) this.#mates.push(request);
    else if (first === second) {
      this.#platformPairs.add(p, q);
      this.#platformPairs.add(q, p);
    } else {
      const [platform, lane] = second === "stream-aligned" ? [p, q] : [q, p];
      this.#workingWith.add(platform, { lane, request });
      this.#partners.add(platform, { lane, request });
    }
  }

  /** a service of which one team at least is no lane */
  #serve(request: ConnectRequest): void {
    const [team, row] = request.ends;
    const [provider, consumer] = [this.typeOf(team), this.typeOf(row)];
    if (provider === "platform" && !TeamArrangement.isRow(consumer))
      this.#over.push({ team: row, row: team, request });
    if (consumer !== "stream-aligned") return;
    if (provider !== "platform") return void this.#under.push({ team, row, request });
    this.#services.set(team, [...(this.#services.get(team) ?? []), request]);
    this.#partners.add(team, { lane: row, request });
  }
}
