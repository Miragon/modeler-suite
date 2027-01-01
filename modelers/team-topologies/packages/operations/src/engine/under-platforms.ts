/**
 * Which lanes go below a platform. The lanes that a platform serves stand right over it, and so
 * does the first lane that works with one which serves none. The next lane that works with it
 * has its place right below the platform, one at most, and under that the lanes that work with
 * it. No lane that a platform serves goes there, as its place says so: the refusal names the
 * move that ends the service.
 */
import { cut, type EngineRefusal } from "@miragon/modeler-operations";
import type { TeamType } from "@miragon/team-topologies-schema-model";

import type { FoundLanes } from "./found-lanes.js";
import type { OfferedBatches } from "./offered-batches.js";
import { type ConnectRequest, type MoveRequest, RequestRefusals } from "./requests.js";

/** the lanes that go right below a platform, top to bottom, and the op that asks for that */
export interface LowerLanes {
  readonly platform: string;
  /** for a new platform the one right over it */
  readonly on: string | undefined;
  readonly lanes: readonly string[];
  readonly op: number;
}

/** a lane that works with a platform, so that it has to stand next to it */
interface Partner {
  readonly lane: string;
  /** the connect of the batch that says so */
  readonly request?: ConnectRequest;
  /** the op that puts it below the platform */
  readonly below: number | undefined;
}

export class UnderPlatforms {
  readonly #found: FoundLanes;
  readonly #offered: OfferedBatches | undefined;

  /** `offered`: the batches a refusal may name */
  constructor(found: FoundLanes, offered: OfferedBatches | undefined) {
    this.#found = found;
    this.#offered = offered;
  }

  all(): readonly LowerLanes[] {
    const { asks, ties, extensions } = this.#found;
    const named = [...asks.workingWith.all].map(([id]) => id);
    const isA = (type: TeamType) => (id: string) => asks.typeOf(id) === type;
    // what else a lane is to work with may leave those next to it no place over their platform, but
    // for a further one, right of the lanes below; it grows as it goes
    const paired = new Set(asks.pairs.flatMap(({ ends }) => ends));
    for (const lane of paired)
      for (const next of ties.all(lane).filter(isA("stream-aligned"))) paired.add(next);
    const over = [...paired].flatMap((lane) => ties.of(lane, "below")).filter(isA("platform"));
    const first = over.filter((id) => !extensions.further.has(id));
    const platforms = new Set([...named, ...asks.services.keys(), ...first]);
    return [...platforms].flatMap((platform) => this.#below(platform) ?? []);
  }

  #below(platform: string): LowerLanes | undefined {
    const partners = this.#partnersOf(platform);
    const { further } = this.#found;
    for (const { lane, request, below } of partners)
      if (request !== undefined && below === undefined && further.serves(platform, lane))
        throw this.#endsService(platform, lane, request);
    const isServing = this.#isServing(platform, partners);
    const over = isServing ? undefined : this.#over(platform, partners);
    const come = partners.filter((partner) => partner !== over);
    const [first] = come;
    if (first === undefined) return undefined;
    const isStaying = (lane: string): boolean => this.#placeOf(lane, platform) !== "elsewhere";
    const under = this.#next(platform, "below").filter(isStaying);
    const [there, ...others] = [...under, ...come.map(({ lane }) => lane)];
    const why = others.length > 0 ? `${cut(there!)} below it` : this.#whyNot(first);
    const asked = come.findLast(({ request }) => request !== undefined);
    if (why === undefined) {
      const { services, pairs, workingWith } = this.#found.asks;
      // the lane over the platform may be the one that the batch names, and this one makes room for it
      const { request } = asked ?? workingWith.of(platform)[0] ?? {};
      const other = (): { readonly op: number } => services.get(platform)?.[0] ?? pairs[0]!.request;
      const op = first.below ?? (request ?? other()).op;
      return {
        platform,
        on: this.#found.asks.overNew(platform),
        lanes: this.#rowFrom(first.lane, "below")!,
        op,
      };
    }
    // one that stands over the platform stays, which refuses the service (triangles.ts)
    if (asked === undefined) return undefined;
    const what =
      `no place next to ${cut(platform)} for ${cut(asked.lane)}: ` +
      `${over === undefined ? "the lanes it serves stand" : `${cut(over.lane)} stands`} over it, and ${why}; ` +
      "leave this connect out";
    throw new RequestRefusals(asked.request).refusal("no-room", what, "model", {
      ids: [platform, asked.lane],
    });
  }

  /**
   * The one that stands over a platform which serves no other: rather one that has no place below.
   * What stands there and works with another platform, or as one with this, stays there
   */
  #over(platform: string, partners: readonly Partner[]): Partner | undefined {
    const there = this.#tiedOver(platform);
    const isFree = ({ lane, below }: Partner): boolean =>
      below === undefined && (there === undefined || there === lane);
    const free = partners.filter(isFree);
    const isLower = (partner: Partner): boolean => this.#whyNot(partner) === undefined;
    const isUpper = ({ lane }: Partner): boolean => this.#rowFrom(lane, "above") !== undefined;
    const upper = free.filter(isUpper);
    return upper.find((one) => !isLower(one)) ?? upper[0] ?? free.find((one) => !isLower(one));
  }

  /** the platform over one that works with it, or the lane there that another platform or a team under its end holds in its place */
  #tiedOver(platform: string): string | undefined {
    const { asks, drawn, extensions, servedUnnamed, ties } = this.#found;
    if (asks.isArriving(platform) || !drawn.has(platform)) return asks.overNew(platform);
    const over = drawn.nearest(platform, "above");
    if (over === undefined) return undefined;
    const isHeld = (id: string): boolean =>
      id !== platform &&
      asks.typeOf(id) === "platform" &&
      !servedUnnamed.isDirect(id, over) &&
      !extensions.further.has(id);
    const isThere =
      asks.typeOf(over) === "platform"
        ? ties.of(platform, "above").includes(over)
        : extensions.anchoring(over).length > 0 || ties.of(over, "below").some(isHeld);
    return isThere ? over : undefined;
  }

  /** the lanes that are to stand next to a platform, but for those that an op puts elsewhere: the one over it first */
  #partnersOf(platform: string): Partner[] {
    const { asks, groups } = this.#found;
    const [over, under] = [this.#next(platform, "above"), this.#next(platform, "below")];
    // a grouping stays with its lanes
    const asked = asks.workingWith.of(platform).filter(({ lane }) => !groups.isAround(lane));
    const isNew = ({ lane }: { readonly lane: string }): boolean =>
      ![...over, ...under].includes(lane) && !asks.serves(platform, lane);
    return [...over.map((lane) => ({ lane })), ...asked.filter(isNew)].flatMap((partner) => {
      const at = this.#placeOf(partner.lane, platform);
      return at === "elsewhere" ? [] : [{ ...partner, below: at }];
    });
  }

  /** the op that puts a lane below the platform, undefined where none says where it stands */
  #placeOf(lane: string, platform: string): number | undefined | "elsewhere" {
    const { asks } = this.#found;
    const move = this.#moveOf(lane);
    const added = asks.lanes.find(({ id }) => id === lane);
    const { hint, op } = move ?? { hint: added?.hint, op: added?.request.op };
    if (asks.leaving.has(lane)) return "elsewhere";
    if (hint === undefined) return undefined;
    // what else the move takes there has to be a lane that works with this one
    const isRow =
      move === undefined || move.ids.every((id) => this.#rowFrom(lane, "below")?.includes(id));
    return hint.side === "below" && hint.anchor === platform && isRow ? op : "elsewhere";
  }

  /** the lanes that stand over or below a platform and work with it: a grouping of them is none */
  #next(platform: string, side: "above" | "below"): string[] {
    const { ties, asks, groups, servedUnnamed } = this.#found;
    const isLane = (id: string): boolean =>
      asks.typeOf(id) === "stream-aligned" && !groups.isAround(id);
    return ties
      .of(platform, side)
      .filter((id) => isLane(id) && !servedUnnamed.isDirect(platform, id));
  }

  /** whether a platform serves a lane in the stack over it after the batch, but for those that go below it */
  #isServing(platform: string, partners: readonly Partner[]): boolean {
    const { asks, servedUnnamed } = this.#found;
    const isGoing = (id: string): boolean =>
      partners.some(({ lane, below }) => lane === id && below !== undefined);
    const isLane = (id: string): boolean => asks.typeOf(id) === "stream-aligned" && !asks.isNew(id);
    const named = asks.services.get(platform) ?? [];
    return (
      named.some(({ ends }) => !asks.leaving.has(ends[1])) ||
      [...servedUnnamed.lanesOf(platform)].some((id) => isLane(id) && !isGoing(id))
    );
  }

  /** the platform that serves a lane after the batch, where the lane stays in its stack */
  #servingOf(lane: string): string | undefined {
    const { asks, servedUnnamed } = this.#found;
    const [asked] = [...asks.services.keys()].filter((id) => asks.serves(id, lane));
    return asked ?? (asks.isNew(lane) ? undefined : servedUnnamed.servingOf(lane)[0]);
  }

  /** why a lane cannot go below a platform that it works with */
  #whyNot({ lane }: Partner): string | undefined {
    const row = this.#rowFrom(lane, "below");
    if (row === undefined)
      return `below it ${cut(lane)} would not stand next to all the lanes it works with`;
    // a move that names a lane ends what a platform serves it
    const moved = this.#moveOf(lane)?.ids ?? [];
    for (const id of row) {
      const platform = moved.includes(id) ? undefined : this.#servingOf(id);
      if (platform !== undefined)
        return `below it ${cut(platform)} would no longer serve ${cut(id)}`;
    }
    return undefined;
  }

  /** a lane next to a platform, and on from there those that work with it, in the only order there is for them; undefined where there is none */
  #rowFrom(lane: string, side: "above" | "below"): readonly string[] | undefined {
    const { asks, groups, ties, servedUnnamed } = this.#found;
    const row = new Set([lane]);
    // it grows as it goes
    for (const at of row) {
      const pairs = asks.pairs.filter(({ ends }) => ends.includes(at));
      const near = new Set([...ties.all(at), ...pairs.flatMap(({ ends }) => ends)]);
      const next = [...near].filter((id) => asks.typeOf(id) === "stream-aligned" && !row.has(id));
      const provides = (lower: string, upper: string): boolean =>
        servedUnnamed.isDirect(lower, upper) ||
        pairs.some(({ ends, isService }) => isService && ends[0] === lower && ends[1] === upper);
      // a provider stands below the lane it serves, and a grouping stays with its lanes
      const isWrong = (id: string): boolean =>
        groups.isAround(id) || (side === "below" ? provides(at, id) : provides(id, at));
      if (next.length > 1 || next.some(isWrong)) return undefined;
      for (const id of next) row.add(id);
    }
    return [...row];
  }

  #moveOf(lane: string): MoveRequest | undefined {
    return this.#found.asks.moves.find(({ ids }) => ids.includes(lane));
  }

  /** a platform serves a lane it is to work with: that takes a move, or a remove where it serves no other, which says that the service ends */
  #endsService(platform: string, lane: string, request: ConnectRequest): EngineRefusal {
    const [low, one] = [cut(platform), cut(lane)];
    const [direct] =
      [...this.#found.ends].find(
        ([, { between, provider }]) => provider === platform && between?.[0] === lane,
      ) ?? [];
    const send = [
      { op: "move", ids: [lane], below: platform },
      ...(direct === undefined ? [] : [{ op: "remove", ids: [direct] }]),
    ].find((op) => this.#offered?.passes([op], request.op));
    const way =
      send === undefined
        ? "leave this connect out"
        : `for the two to work together instead, send ${JSON.stringify(send)} before this connect: ${low} no longer serves ${one} then`;
    const what =
      `${one} stands over ${low}, which serves it; two teams have one interaction, and another ` +
      `mode would end the service; ${way}`;
    return new RequestRefusals(request).refusal("pair-exists", what, "model", {
      ids: [platform, lane],
    });
  }
}
