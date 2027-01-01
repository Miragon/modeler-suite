/**
 * The further platforms of a stack after a batch. The first platform stands under all lanes that
 * reach over it; one that serves or works with others stands right of it, under an extension of
 * its own lanes (lane-extensions.ts, lane-unders.ts). So these stand one below the other, and the
 * first platform serves all of them or none, as a gap parts those that it serves from the others.
 */
import { cut, type EngineRefusal, idList } from "@miragon/modeler-operations";

import type { DrawnStacks } from "./drawn-stacks.js";
import type { LaneAsks } from "./lane-asks.js";
import type { LaneExtensions } from "./lane-extensions.js";
import { MODELER } from "./modeler.js";
import { NAMED } from "./named.js";
import type { OfferedBatches } from "./offered-batches.js";
import {
  type ConnectRequest,
  type MoveRequest,
  type PlaceRequest,
  RequestRefusals,
} from "./requests.js";
import type { ServedLanes } from "./served-lanes.js";
import type { StackRow, StackRows } from "./stack-rows.js";
import type { Ties } from "./ties.js";

/** of the lanes that a batch found (found-lanes.ts) */
interface Found {
  readonly asks: LaneAsks;
  readonly drawn: DrawnStacks;
  readonly ties: Ties;
  readonly servedBefore: ServedLanes;
  readonly servedUnnamed: ServedLanes;
  readonly extensions: LaneExtensions;
}

/** the platforms of a stack: those under all lanes that reach over them, and the further ones */
export interface StackPlatforms {
  readonly platforms: readonly string[];
  readonly further: readonly string[];
}

export class FurtherPlatforms {
  readonly #found: Found;
  readonly #offered: OfferedBatches | undefined;
  /** the lanes of each, top to bottom once their stack has its order */
  readonly #lanes = new Map<string, readonly string[]>();
  /** those of each lane */
  readonly #by = new Map<string, Set<string>>();

  /** `offered`: the batches a refusal may name */
  constructor(found: Found, offered: OfferedBatches | undefined) {
    this.#found = found;
    this.#offered = offered;
  }

  /**
   * Tells the platforms of a stack apart; `here`: its lanes after the batch. The first one is
   * that which stands there, of several beside each other one that serves all lanes of the others,
   * but for one that serves nobody and leaves room for another over it, and of several new ones that
   * with the most lanes. Those that have the same lanes stand beside each other under all of them,
   * but for a new one beside one that stands, and so does one that stands there and serves nobody:
   * the lane that it works with can be lowest. One that is drawn into another stays with that, as
   * no op takes it out. The first one also serves a lane that a move takes in, though no op says so,
   * unless the batch ended just that.
   */
  split(platforms: readonly string[], here: readonly string[]): StackPlatforms {
    const { asks, drawn, extensions, servedBefore } = this.#found;
    const isStanding = (id: string): boolean => !asks.isArriving(id);
    const standing = platforms.filter(isStanding);
    const lanesOf = (id: string): ReadonlySet<string> =>
      new Set(
        isStanding(id) ? here.filter((lane) => this.serves(id, lane)) : this.#lanesFor(id, here),
      );
    const lanes = new Map(platforms.map((id) => [id, lanesOf(id)]));
    const count = (id: string): number => lanes.get(id)!.size;
    const near = standing.filter((id) => count(id) > 0 || !drawn.hasRoomOver(id));
    const isMoved = (lane: string): boolean => asks.moves.some(({ ids }) => ids.includes(lane));
    const hasAll = (id: string, other: string): boolean =>
      [...lanes.get(other)!].every((lane) => lanes.get(id)!.has(lane) || isMoved(lane));
    const abreast = near.filter((id) => count(id) > 0 && !extensions.further.has(id));
    const first =
      abreast.find((id) => abreast.every((other) => hasAll(id, other))) ??
      near.find((id) => count(id) > 0) ??
      near[0] ??
      [...platforms].sort((a, b) => count(b) - count(a))[0];
    const isTakenIn = (lane: string): boolean =>
      isMoved(lane) && !servedBefore.lanesOf(first!).has(lane);
    const isAlike = (id: string): boolean => {
      const own = lanes.get(first!)!;
      const others = [...lanes.get(id)!].filter((lane) => own.has(lane) || !isTakenIn(lane));
      return (
        isStanding(id) === isStanding(first!) &&
        others.length === own.size &&
        others.every((lane) => own.has(lane))
      );
    };
    const isFixed = (id: string): boolean => isStanding(id) && drawn.isOnTeam(id);
    const isUnderAll = (id: string): boolean => count(id) === 0 || isAlike(id) || isFixed(id);
    const stood = here
      .flatMap((lane) => extensions.reached(lane).map(({ id }) => id))
      .filter((id) => extensions.further.has(id));
    const further = [...new Set([...stood, ...platforms.filter((id) => !isUnderAll(id))])];
    for (const id of further) this.add(id, this.#lanesFor(id, here));
    return { platforms: platforms.filter(isUnderAll), further };
  }

  /** the lanes that a platform serves after the batch, or works with; one that serves some also those that an op puts right over it */
  #lanesFor(platform: string, here: readonly string[]): string[] {
    const { asks, ties } = this.#found;
    const own = new Set(asks.workingWith.of(platform).map(({ lane }) => lane));
    for (const id of ties.of(platform, "above")) if (!asks.isNew(id)) own.add(id);
    const isServed = (lane: string): boolean => this.serves(platform, lane);
    if (here.some(isServed)) for (const lane of asks.lanesOver(platform)) own.add(lane);
    return here.filter((lane) => own.has(lane) || isServed(lane));
  }

  /** where the lowest lane that a further platform serves is among the rows, -1 for any other platform */
  lowestAmong(rows: readonly StackRow[], platform: string): number {
    if (!this.#lanes.has(platform)) return -1;
    return rows.findLastIndex(({ id }) => this.serves(platform, id));
  }

  /** whether a lane stands right over the first that a further platform serves, with no gap to part them as the first platform serves both */
  isOver(lane: string, lanes: readonly string[]): boolean {
    const { extensions, servedUnnamed } = this.#found;
    const next = lanes[lanes.indexOf(lane) + 1];
    const isFirst = ([platform, [top]]: readonly [string, readonly string[]]): boolean =>
      top !== undefined && top === next && this.serves(platform, top);
    return servedUnnamed.isServed(lane) && [...extensions.further].some(isFirst);
  }

  /** the lane right over those of a further platform that has or gets another team under its end: unless it is the lowest, that end would reach over the platform too */
  reachingPast(rows: readonly StackRow[]): string | undefined {
    const firsts = [...this.#lanes]
      .filter(([platform, lanes]) => lanes.some((lane) => this.serves(platform, lane)))
      .map(([, lanes]) => rows.find(({ id }) => lanes.includes(id)));
    const isOver = (at: number): boolean =>
      rows[at + 1] !== undefined && firsts.includes(rows[at + 1]);
    return rows.find(({ id, isServed }, at) => isServed && isOver(at) && this.#isExtended(id))?.id;
  }

  /** whether a lane has another team under its end than a further platform, or gets one that works with no other lane */
  #isExtended(lane: string): boolean {
    const { asks, extensions, ties } = this.#found;
    const isLane = (id: string): boolean => asks.typeOf(id) === "stream-aligned";
    const isTeam = ({ id }: { readonly id: string }): boolean => !extensions.further.has(id);
    const isComing = asks.under.some(
      ({ team, row }) => row === lane && asks.isAlone(team) && !ties.all(team).some(isLane),
    );
    return isComing || extensions.reached(lane).some(isTeam);
  }

  /** whether a platform serves a lane after the batch */
  serves(platform: string, lane: string): boolean {
    const { asks, servedUnnamed } = this.#found;
    const isStill = !asks.isNew(lane) && servedUnnamed.lanesOf(platform).has(lane);
    return isStill || asks.serves(platform, lane);
  }

  /** a platform is a further one of these lanes */
  add(platform: string, lanes: readonly string[]): void {
    this.#lanes.set(platform, lanes);
    for (const lane of lanes) this.#by.set(lane, (this.#by.get(lane) ?? new Set()).add(platform));
  }

  /** the lowest of its lanes, undefined for one that has none left */
  lowestOf(platform: string): string | undefined {
    return this.#lanes.get(platform)?.at(-1);
  }

  /** whether two lanes are of one of them */
  areTogether(a: string, b: string): boolean {
    const others = this.#by.get(b);
    return others !== undefined && [...(this.#by.get(a) ?? [])].some((id) => others.has(id));
  }

  /** the lanes of each among these */
  among(rows: readonly StackRow[]): readonly (readonly string[])[] {
    const platforms = new Set(rows.flatMap(({ id }) => [...(this.#by.get(id) ?? [])]));
    return [...platforms].map((id) => this.#lanes.get(id)!);
  }

  /** those that stand under a lane, the lowest of theirs, and those that it reaches over to one below it */
  at(lane: string): { readonly under: readonly string[]; readonly over: readonly string[] } {
    const all = [...(this.#by.get(lane) ?? [])];
    const isUnder = (id: string): boolean => this.#lanes.get(id)!.at(-1) === lane;
    return { under: all.filter(isUnder), over: all.filter((id) => !isUnder(id)) };
  }

  /** takes the order that the lanes of a stack have now; refuses one that does not say whom a further platform serves */
  settle({ platforms, further }: StackPlatforms, rows: StackRows): void {
    for (const id of further) {
      const own = this.#ownOf(id, rows);
      const lanes = own.map((row) => row.id);
      const served = own.filter(({ isServed }) => isServed).map((row) => row.id);
      if (served.length > 0 && served.length < own.length)
        throw this.#crossing(id, platforms, { lanes, served });
      if (!FurtherPlatforms.#areNext(own, rows)) throw this.#apart(id, lanes);
      rows.close(rows.indexOf(lanes[0]!), own.length);
      this.#lanes.set(id, lanes);
    }
    for (const id of further) this.#part(id, rows);
  }

  /** whether lanes in their order stand one right below the other */
  static #areNext(lanes: readonly StackRow[], { all }: StackRows): boolean {
    const at = all.indexOf(lanes[0]!);
    return lanes.every((lane, i) => lane === all[at + i]);
  }

  /** its lanes in their order, but for one that a move takes away from the others: that it serves no longer */
  #ownOf(platform: string, rows: StackRows): readonly StackRow[] {
    const own = rows.all.filter((row) => this.#lanes.get(platform)!.includes(row.id));
    const named = this.#found.asks.partners.of(platform).map(({ lane }) => lane);
    const isGone = (id: string): boolean => this.#moveOf([id]) !== undefined && !named.includes(id);
    const stay = own.filter(({ id }) => !isGone(id));
    if (FurtherPlatforms.#areNext(own, rows)) return own;
    for (const { id } of own) if (isGone(id)) this.#by.get(id)!.delete(platform);
    return stay;
  }

  /**
   * A lane that is extended over another team right above those that a further platform serves would
   * be served too: a gap parts them, unless the first platform serves both
   */
  #part(platform: string, rows: StackRows): void {
    const { asks, extensions } = this.#found;
    const lanes = this.#lanes.get(platform)!;
    if (!lanes.some((lane) => this.serves(platform, lane))) return;
    const at = rows.indexOf(lanes[0]!);
    const upper = rows.all[at - 1];
    if (upper === undefined || upper.isServed) return;
    const isExtended =
      this.#by.has(upper.id) ||
      extensions.reached(upper.id).length > 0 ||
      asks.under.some(({ row }) => row === upper.id);
    if (isExtended) rows.part(at);
  }

  /** refuses a lane that is to go below a further platform: the lanes there stand under the first one alone */
  checkBelow(platform: string, lane: string, stacks: readonly StackPlatforms[]): void {
    const stack = stacks.find(({ further }) => further.includes(platform));
    if (stack === undefined) return;
    const { request } = this.#found.asks.partners.of(platform).at(-1) ?? {};
    const [first] = stack.platforms;
    const beside = first === undefined ? "the others" : cut(first);
    const what =
      `no place next to ${cut(platform)} for ${cut(lane)}: another lane stands over it, and below it none ` +
      `goes, as it stands right of ${beside}; `;
    throw this.#refusal(request, what, [platform, lane]);
  }

  /** the first platform serves some lanes of a further one and not the others: it can serve them all */
  #crossing(
    platform: string,
    platforms: readonly string[],
    { lanes, served }: { readonly lanes: readonly string[]; readonly served: readonly string[] },
  ): EngineRefusal {
    // what goes among the lanes that one serves is served by it as they are, though no op says so
    const first = platforms.find((id) => this.serves(id, served[0]!)) ?? platforms[0]!;
    const others = lanes.filter((id) => !served.includes(id));
    const request =
      this.#requestOf(platform, lanes) ?? this.#requestOf(first, served) ?? this.#moveOf(lanes);
    const sends = others.map((consumer) => ({
      op: "connect",
      mode: "x-as-a-service",
      provider: first,
      consumer,
    }));
    const isHelping = request !== undefined && this.#offered?.passes(sends, request.op) === true;
    const way = isHelping
      ? `connect ${cut(first)} to ${idList(others, NAMED, "and")} too, or `
      : "";
    const what =
      `no place for ${cut(platform)} under ${idList(lanes, NAMED, "and")}: ${cut(first)} serves ` +
      `${idList(served, NAMED, "and")} and not ${idList(others, NAMED, "and")}, so a gap parts them; `;
    return this.#refusal(request, what + way, [platform, first]);
  }

  #apart(platform: string, lanes: readonly string[]): EngineRefusal {
    const request = this.#moveOf(lanes) ?? this.#requestOf(platform, lanes);
    const what =
      `no place for ${cut(platform)} under ${idList(lanes, NAMED, "and")}, which would not stand ` +
      "one right below the other; ";
    return this.#refusal(request, what, [platform]);
  }

  #moveOf(lanes: readonly string[]): MoveRequest | undefined {
    const { moves } = this.#found.asks;
    return moves.findLast(({ ids }) => ids.some((id) => lanes.includes(id)));
  }

  #requestOf(platform: string, lanes: readonly string[]): ConnectRequest | undefined {
    const partners = this.#found.asks.partners.of(platform);
    return partners.findLast(({ lane }) => lanes.includes(lane))?.request;
  }

  #refusal(request: PlaceRequest | undefined, what: string, ids: readonly string[]): EngineRefusal {
    const verb = request?.kind === "connect" ? (request.verb ?? "connect") : request?.kind;
    const out = verb === undefined ? `a person places it in ${MODELER}` : `leave this ${verb} out`;
    return new RequestRefusals(request).refusal("no-room", what + out, "model", { ids: [...ids] });
  }
}
