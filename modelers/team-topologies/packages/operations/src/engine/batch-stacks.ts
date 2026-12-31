/**
 * The stacks of lanes a batch works on, and which of them each lane and platform it adds
 * goes to: a lane next to its hint, else over the platform a connect names for it, else to
 * the lanes it works with, else on with the arrangement; a platform under the lanes it is
 * to serve. One for new lanes alone, where the stack has a platform already, gets a stack of
 * its own, and so does what a hint puts below a flow or below the platform of another stack.
 */
import { TeamArrangement } from "./arrangement.js";
import { Box } from "./box.js";
import type { DrawnStacks } from "./drawn-stacks.js";
import type { FoundLanes } from "./found-lanes.js";
import type { LaneAsks, NewTeam } from "./lane-asks.js";
import type { LaneGroups } from "./lane-groups.js";
import type { Anchor, MoveRequest } from "./requests.js";
import type { TeamNode } from "@miragon/team-topologies-schema-model";
import { MAX_LANE_GAP } from "@miragon/team-topologies-schema-model/interactions";

export interface BatchStack {
  /** as drawn, top to bottom, those the batch removed too */
  readonly lanes: readonly string[];
  /** under it, with those the batch adds */
  readonly platforms: string[];
  /** the lanes the batch adds, in the ops' order */
  readonly added: NewTeam[];
  readonly moves: MoveRequest[];
  /** the flow or the platform that the hints which open the stack name */
  readonly below?: string | undefined;
}

export class BatchStacks {
  readonly #drawn: DrawnStacks;
  readonly #asks: LaneAsks;
  readonly #groups: LaneGroups;
  /** the teams as the batch found them, with the lanes it removed */
  readonly #teams: readonly TeamNode[];
  /** the stacks opened so far, by the lanes and platforms drawn there, and by the new ones that go there */
  readonly #drawnIn = new Map<string, BatchStack>();
  readonly #joined = new Map<string, BatchStack>();
  /** those that hints open, by what they name */
  readonly #below = new Map<string, BatchStack>();
  readonly #all: BatchStack[] = [];

  constructor({ drawn, teams, asks, groups }: FoundLanes) {
    this.#drawn = drawn;
    this.#teams = teams;
    this.#asks = asks;
    this.#groups = groups;
  }

  /** every stack that the batch changes, from the top, as a higher one moves those under it; `gone`: the lanes it removed, and those that lost a team under their end */
  run(gone: readonly string[]): readonly BatchStack[] {
    const { leaving, under, beside, pairs, workingWith } = this.#asks;
    const rows = [...[...under, ...beside].map(({ row }) => row), ...pairs.flatMap((p) => p.ends)];
    for (const { id, hint } of this.#asks.platforms)
      if (hint !== undefined && this.#isStaying(id, hint.anchor)) this.#asks.stay(id);
    for (const row of [...leaving, ...rows, ...workingWith.values()]) this.#of(row);
    for (const lane of gone) this.#stood(lane);
    const isLate = ({ hint }: MoveRequest): boolean => this.#asks.isArriving(hint.anchor);
    for (const move of this.#asks.moves) if (!isLate(move)) this.#move(move);
    for (const lane of this.#asks.lanes) this.#hinted(lane);
    for (const [platform, connects] of this.#asks.services) {
      const lanes = connects.map(({ ends }) => ends[1]);
      const stack = this.#under(platform, lanes);
      if (stack === undefined) continue;
      for (const lane of this.#asks.lanes.filter(({ id }) => lanes.includes(id)))
        if (lane.hint === undefined) this.#join(lane, stack);
        // another platform for it comes to the same stack
        else this.#hinted(lane);
    }
    for (const lane of this.#asks.lanes)
      if (lane.hint === undefined) this.#join(lane, this.#next(lane.id) ?? this.#main());
    // a hint names what an earlier op adds: a lane above a new platform, one below a new lane
    for (const team of this.#asks.platforms) this.#idle(team);
    for (const lane of this.#asks.lanes) this.#hinted(lane);
    for (const team of this.#asks.platforms) this.#idle(team);
    for (const move of this.#asks.moves) if (isLate(move)) this.#move(move);
    const isApart = ({ below }: BatchStack): number => Number(below !== undefined);
    return this.#all.sort((a, b) => this.#top(a) - this.#top(b) || isApart(a) - isApart(b));
  }

  /** whether a platform of the topology stands right under the stack of a lane that it has, or it or the lane is a grouping, or it is in one: the placement pass moves it then */
  #isStaying(platform: string, lane: string): boolean {
    if (this.#asks.isNew(platform)) return false;
    if (this.#groups.has(platform) || this.#groups.has(lane)) return true;
    const box = this.#drawn.box(platform);
    const on = this.#drawn.in(box);
    if (this.#teams.some(({ id }) => id !== platform && on.includes(id))) return true;
    if (this.#asks.isNew(lane)) return false;
    const { lanes, platforms } = this.#drawn.of(lane);
    const gap = Box.hundredths(box.y - this.#drawn.box(lanes.at(-1)!).bottom);
    return platforms.includes(platform) && gap <= MAX_LANE_GAP;
  }

  /** where a stack started; one that the batch starts comes after those, and those that hints open last */
  #top({ lanes, platforms }: BatchStack): number {
    const drawn = [...lanes, ...platforms.filter((id) => !this.#asks.isArriving(id))];
    return Math.min(...drawn.map((id) => this.#drawn.box(id).y), Number.MAX_VALUE);
  }

  #join(lane: NewTeam, stack: BatchStack): void {
    if (this.#joined.has(lane.id)) return;
    stack.added.push(lane);
    this.#joined.set(lane.id, stack);
  }

  /** after the platforms there, but for one that a hint puts left of one of them */
  #add(platform: string, stack: BatchStack, hint?: Anchor): void {
    const at = hint?.side === "leftOf" ? stack.platforms.indexOf(hint.anchor) : -1;
    stack.platforms.splice(at < 0 ? stack.platforms.length : at, 0, platform);
    this.#joined.set(platform, stack);
  }

  /** a platform that no connect names goes under lanes that have none */
  #idle({ id, hint }: NewTeam): void {
    if (this.#joined.has(id)) return;
    const stack = hint === undefined ? this.#main() : this.#over(hint);
    if (stack?.platforms.length === 0) this.#add(id, stack);
  }

  /** the stack that a hint puts a platform under */
  #over({ side, anchor }: Anchor): BatchStack | undefined {
    const isUnder = side === "below" && this.#asks.typeOf(anchor) === "stream-aligned";
    return isUnder ? this.#of(anchor) : undefined;
  }

  /** the stack of a lane or a platform, undefined for one that has none */
  #of(id: string): BatchStack | undefined {
    return this.#joined.get(id) ?? (this.#asks.isArriving(id) ? undefined : this.#stood(id));
  }

  /** the stack a lane or a platform of the drawing stands in or under, whatever became of it */
  #stood(id: string): BatchStack | undefined {
    const known = this.#drawnIn.get(id);
    if (known !== undefined) return known;
    const team = this.#teams.find((t) => t.id === id);
    if (team?.type === "stream-aligned") {
      const { lanes, platforms } = this.#drawn.of(id);
      return this.#open(lanes, platforms);
    }
    if (team?.type !== "platform") return undefined;
    const over = this.#drawn.nearest(id, "above");
    const lane = this.#teams.find((t) => t.id === over && t.type === "stream-aligned");
    if (lane === undefined) return this.#open([], [id]);
    return this.#stood(lane.id);
  }

  #open(lanes: readonly string[], under: readonly string[], below?: string): BatchStack {
    const { leaving } = this.#asks;
    const platforms = under.filter((id) => !leaving.has(id) && !this.#asks.isArriving(id));
    const stack: BatchStack = { lanes, platforms, added: [], moves: [], below };
    this.#all.push(stack);
    for (const id of [...lanes, ...platforms]) this.#drawnIn.set(id, stack);
    return stack;
  }

  /** above or below a lane, or right above the platforms, a lane goes into that stack from wherever it stands */
  #move(move: MoveRequest): void {
    const { side, anchor } = move.hint;
    if (move.ids.includes(anchor)) return;
    // with the grouping of lanes goes what stands in it: that is no matter of a stack
    const isIn = !this.#asks.leaving.has(anchor) && !move.ids.some((id) => this.#groups.has(id));
    const over = isIn ? this.#of(anchor) : undefined;
    const isUnder = side === "below" && over?.platforms.includes(anchor) === true;
    // with a platform that comes in for them, the lanes start a stack as new ones do
    const stack = isUnder && this.#hasOwn(move.ids, anchor) ? this.#apart(anchor) : over;
    // a stack that a lane goes from closes up
    const from = move.ids.filter((id) => this.#of(id) !== stack);
    if (stack === undefined || (isUnder && stack === over)) return this.#asks.leave(move.ids);
    const ids = [...move.ids].sort((a, b) => this.#drawn.box(a).y - this.#drawn.box(b).y);
    this.#asks.join(from);
    for (const id of from) this.#joined.set(id, stack);
    stack.moves.push({ ...move, ids });
  }

  /** whether another platform than `under` comes in to serve one of `lanes` */
  #hasOwn(lanes: readonly string[], under: string): boolean {
    return [...this.#asks.services.keys()].some(
      (platform) =>
        platform !== under &&
        this.#asks.isArriving(platform) &&
        lanes.some((lane) => this.#asks.serves(platform, lane)),
    );
  }

  /**
   * A lane with a hint above or below a lane, or above the platforms of a stack; one below a flow
   * or a platform goes where the connects of the batch say, else into a stack of its own. Any
   * other hint is the placement pass's.
   */
  #hinted(lane: NewTeam): void {
    const { id, hint } = lane;
    if (hint === undefined || this.#joined.has(id)) return;
    const { side, anchor } = hint;
    if (side !== "above" && side !== "below") return;
    // a lane that the platform is to serve stands over it, whatever the hint
    if (this.#isApart(hint) && !this.#asks.serves(anchor, id)) {
      const stack = this.#servedIn(id) ?? this.#next(id) ?? this.#apart(anchor);
      return this.#join({ ...lane, hint: undefined }, stack);
    }
    const stack = this.#of(anchor);
    const own = this.#ownOf(id);
    if (stack === undefined) return;
    if (own === undefined || !this.#isTaken(stack, own)) return this.#join(lane, stack);
    // it comes in with its platform, which may have no stack yet
    const apart = this.#of(own);
    if (apart !== undefined) this.#join({ ...lane, hint: undefined }, apart);
  }

  /** the platform that comes with new lanes, this one among them, to serve nobody else */
  #ownOf(lane: string): string | undefined {
    if (this.#servedIn(lane) !== undefined) return undefined;
    return [...this.#asks.services].find(
      ([platform, connects]) =>
        this.#asks.serves(platform, lane) && connects.every(({ ends }) => this.#isAdded(ends)),
    )?.[0];
  }

  #isHinted(lane: string): boolean {
    return this.#asks.lanes.some(({ id, hint }) => id === lane && hint !== undefined);
  }

  #isAdded(ids: readonly string[]): boolean {
    return ids.every((id) => this.#asks.isNew(id));
  }

  /** whether another platform than `own` stands under a stack, or is to serve a lane there */
  #isTaken(stack: BatchStack, own: string): boolean {
    return [...stack.platforms, ...this.#asks.services.keys()].some(
      (platform) =>
        platform !== own &&
        (stack.platforms.includes(platform) ||
          stack.added.some(({ id }) => this.#asks.serves(platform, id))),
    );
  }

  /** whether a hint names the end of what stands over it: a flow, or a platform */
  #isApart({ side, anchor }: Anchor): boolean {
    const isEnd = this.#asks.typeOf(anchor) === "platform" || this.#asks.isFlow(anchor);
    return side === "below" && isEnd;
  }

  /** the stack of what hints put below a flow or a platform */
  #apart(anchor: string): BatchStack {
    const stack = this.#below.get(anchor) ?? this.#open([], [], anchor);
    this.#below.set(anchor, stack);
    return stack;
  }

  /** the stack over a platform of the topology that a connect names for the lane */
  #servedIn(lane: string): BatchStack | undefined {
    const platforms = [...this.#asks.services.keys()].filter(
      (platform) => !this.#asks.isArriving(platform) && this.#asks.serves(platform, lane),
    );
    return platforms.flatMap((platform) => this.#of(platform) ?? [])[0];
  }

  /** the stack over a platform that is to serve `lanes` */
  #under(platform: string, lanes: readonly string[]): BatchStack | undefined {
    if (!this.#asks.isArriving(platform)) return this.#of(platform);
    const hint = this.#asks.platforms.find(({ id }) => id === platform)?.hint;
    const stack = this.#overNew(hint, lanes);
    if (stack !== undefined) this.#add(platform, stack, hint);
    return stack;
  }

  #overNew(hint: Anchor | undefined, lanes: readonly string[]): BatchStack | undefined {
    if (hint === undefined) return this.#free(lanes);
    if (this.#isApart(hint)) return this.#first(lanes) ?? this.#apart(hint.anchor);
    const over = this.#over(hint);
    // new lanes that no other hint names get a stack with the platform, wherever it is to stand,
    // and so do those of another platform that it is to stand beside
    const isFree =
      lanes.includes(hint.anchor) ||
      lanes.some((lane) => this.#asks.serves(hint.anchor, lane)) ||
      !lanes.some((lane) => this.#isHinted(lane));
    const isOwn = over === undefined ? isFree : over.platforms.length > 0;
    return isOwn && this.#isAdded(lanes) ? this.#free(lanes) : over;
  }

  /** the stack of the first of `lanes` that has one */
  #first(lanes: readonly string[]): BatchStack | undefined {
    return lanes.flatMap((lane) => this.#of(lane) ?? [])[0];
  }

  /** the stack of the first of `lanes` that has one, else one without a platform */
  #free(lanes: readonly string[]): BatchStack {
    const main = this.#main();
    return this.#first(lanes) ?? (main.platforms.length === 0 ? main : this.#open([], []));
  }

  /** the stack of a lane that a new one works with, or shares a team with */
  #next(lane: string): BatchStack | undefined {
    const { pairs, beside } = this.#asks;
    const partners = pairs.flatMap(({ ends }) => (ends.includes(lane) ? ends : []));
    const teams = beside.filter(({ row }) => row === lane).map(({ team }) => team);
    const sharing = beside.filter(({ team }) => teams.includes(team)).map(({ row }) => row);
    return [...partners, ...sharing].flatMap((id) => this.#of(id) ?? [])[0];
  }

  /** the stack a new lane goes on with: the one the arrangement ends in, else the one over the uppermost platform */
  #main(): BatchStack {
    const drawn = TeamArrangement.of(this.#teams, "lanes");
    const platforms = this.#teams.filter((t) => t.type === "platform");
    const last = drawn.members.at(-1) ?? platforms.sort((a, b) => drawn.compare(a, b))[0];
    const standing = last && this.#of(last.id);
    const first = this.#all.find(({ below }) => below === undefined);
    return standing ?? first ?? this.#open([], []);
  }
}
