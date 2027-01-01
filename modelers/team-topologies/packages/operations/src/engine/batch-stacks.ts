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
import type { FurtherPlatforms } from "./further-platforms.js";
import type { HubTeams } from "./hub-teams.js";
import type { LaneAsks, NewTeam } from "./lane-asks.js";
import type { LaneExtensions } from "./lane-extensions.js";
import type { LaneGroups } from "./lane-groups.js";
import type { Anchor, MoveRequest } from "./requests.js";
import type { ServedLanes } from "./served-lanes.js";
import type { TeamNode } from "@miragon/team-topologies-schema-model";
import type { Ties } from "./ties.js";
import type { LowerLanes } from "./under-platforms.js";
import { MAX_LANE_GAP } from "@miragon/team-topologies-schema-model/interactions";

export interface BatchStack {
  /** as drawn, top to bottom, those the batch removed too */
  readonly lanes: readonly string[];
  /** under all its lanes, with those the batch adds, and the further ones (further-platforms.ts) */
  readonly platforms: readonly string[];
  readonly further: readonly string[];
  /** the lanes the batch adds, in the ops' order */
  readonly added: NewTeam[];
  readonly moves: MoveRequest[];
  /** the flow or the platform that the hints which open the stack name */
  readonly below?: string | undefined;
  /** the platform right over it, which its first lane works with (under-platforms.ts) */
  readonly under?: string;
  /** the platform right over that one, where the batch adds it */
  readonly on?: string | undefined;
}

/** one while the ops add to it, all its platforms among those under it */
interface OpenStack extends BatchStack {
  readonly platforms: string[];
}

export class BatchStacks {
  readonly #drawn: DrawnStacks;
  readonly #asks: LaneAsks;
  readonly #groups: LaneGroups;
  /** the teams as the batch found them, with the lanes it removed */
  readonly #teams: readonly TeamNode[];
  /** the stacks opened so far, by the lanes and platforms drawn there, and by the new ones that go there */
  readonly #drawnIn = new Map<string, OpenStack>();
  readonly #joined = new Map<string, OpenStack>();
  /** those that hints open, by what they name */
  readonly #below = new Map<string, OpenStack>();
  readonly #all: OpenStack[] = [];
  readonly #further: FurtherPlatforms;
  readonly #extensions: LaneExtensions;
  readonly #served: ServedLanes;
  readonly #isUnder: boolean;
  #hasChoice = false;
  readonly #hubs: HubTeams;
  readonly #lower: readonly LowerLanes[];
  readonly #ties: Ties;

  /** `lower`: the lanes that go below a platform */
  constructor(found: FoundLanes, lower: readonly LowerLanes[]) {
    const { drawn, teams, asks, groups, ties, further, hubs, extensions, served } = found;
    this.#drawn = drawn;
    this.#teams = teams;
    this.#asks = asks;
    this.#groups = groups;
    this.#ties = ties;
    this.#lower = lower;
    this.#further = further;
    this.#hubs = hubs;
    this.#extensions = extensions;
    this.#served = served;
    this.#isUnder = found.isUnder;
  }

  /** every stack that the batch changes, from the top, as a higher one moves those under it; `gone`: the lanes it removed, and those that lost a team under their end */
  run(gone: readonly string[]): readonly BatchStack[] {
    this.#arrive();
    for (const { id, hint } of this.#asks.platforms)
      if (hint !== undefined && this.#isStaying(id, hint.anchor)) this.#asks.stay(id);
    this.#openNamed(gone);
    const isLate = ({ hint }: MoveRequest): boolean => this.#asks.isArriving(hint.anchor);
    const moves = this.#asks.moves.filter(({ ids }) => !ids.some((id) => this.#isLowered(id)));
    for (const move of moves) if (!isLate(move)) this.#move(move);
    for (const lane of this.#asks.lanes) this.#hinted(lane);
    this.#joinServed();
    for (const lane of this.#asks.lanes)
      if (lane.hint === undefined) this.#join(lane, this.#next(lane.id) ?? this.#main());
    this.#joinWorking();
    // one that a team at the lanes runs on, or stands beside, comes before one that works with nobody
    const isPlatform = (id: string): boolean => this.#asks.typeOf(id) === "platform";
    const on = new Set([...this.#hubs.all].map((hub) => hub.beside.find(isPlatform) ?? hub.on));
    const last = ({ id }: NewTeam): number => Number(!on.has(id));
    const platforms = [...this.#asks.platforms].sort((a, b) => last(a) - last(b));
    // a hint names what an earlier op adds: a lane above a new platform, one below a new lane
    for (const team of platforms) this.#idle(team);
    for (const lane of this.#asks.lanes) this.#hinted(lane);
    for (const team of platforms) this.#idle(team);
    for (const move of moves) if (isLate(move)) this.#move(move);
    return this.#ordered(this.#all.map((stack) => this.#split(stack)));
  }

  /** whether a platform goes beside a lane, and could go under the end of that */
  get hasChoice(): boolean {
    return this.#hasChoice;
  }

  /** the stacks of what the ops name, and those of the lanes that go below a platform */
  #openNamed(gone: readonly string[]): void {
    const { leaving, under, beside, pairs, workingWith } = this.#asks;
    const rows = [...[...under, ...beside].map(({ row }) => row), ...pairs.flatMap((p) => p.ends)];
    const partners = [...workingWith.all].flatMap(([, lanes]) => lanes.map(({ lane }) => lane));
    const hubs = [...this.#hubs.all].flatMap(({ under, on, isAsked }) =>
      isAsked ? [under, on].filter((row) => row !== undefined) : [],
    );
    for (const row of [...leaving, ...rows, ...partners, ...hubs]) this.#of(row);
    for (const lane of gone) this.#stood(lane);
    for (const lanes of this.#lower) this.#hang(lanes);
  }

  /** the platforms that are to serve lanes, with the new ones of these: a lane goes over one that stands there before one that comes to it */
  #joinServed(): void {
    const isComing = ([platform]: readonly [string, unknown]): number =>
      Number(this.#asks.isArriving(platform));
    for (const [platform, connects] of [...this.#asks.services].sort(
      (a, b) => isComing(a) - isComing(b),
    )) {
      const lanes = connects.map(({ ends }) => ends[1]);
      const stack = this.#under(platform, lanes);
      if (stack === undefined) continue;
      for (const lane of this.#asks.lanes.filter(({ id }) => lanes.includes(id)))
        if (lane.hint === undefined) this.#join(lane, stack);
        // another platform for it comes to the same stack
        else this.#hinted(lane);
    }
  }

  /** the platforms that come in and only work with lanes: under the end of these where that says no more than that, else beside them */
  #joinWorking(): void {
    for (const [platform, partners] of [...this.#asks.workingWith.all]) {
      if (!this.#asks.isArriving(platform) || this.#joined.has(platform)) continue;
      const lanes = partners.map(({ lane }) => lane).filter((lane) => !this.#isLowered(lane));
      const stack = this.#first(lanes);
      if (stack === undefined) continue;
      if (this.#isBeside(platform, lanes, stack)) this.#asks.seatBeside(platform);
      else this.#add(platform, stack);
    }
  }

  /**
   * Whether a new platform stands beside the lanes that it works with: a hint says so, or under the
   * end of the lowest it would stand in the grouping around that, or right over lanes of a further one.
   * And so it does where the grouping would only get wider, or a team that runs on the platform stands
   * there, unless it has no room beside the lane
   */
  #isBeside(platform: string, lanes: readonly string[], stack: OpenStack): boolean {
    if (!this.#asks.isNew(platform)) return false;
    const { hint } = this.#asks.platforms.find(({ id }) => id === platform)!;
    if (hint?.side === "leftOf" || hint?.side === "rightOf") return lanes.includes(hint.anchor);
    const lowest = stack.lanes.findLast((lane) => lanes.includes(lane));
    if (stack.platforms.length === 0 || lowest === undefined) return false;
    if (this.#groups.reachesUnder(lowest) || this.#further.isOver(lowest, stack.lanes)) return true;
    const isTeam = (id: string): boolean => !TeamArrangement.isRow(this.#asks.typeOf(id));
    const isRunOn = (id: string): boolean => this.#ties.of(id, "above").some(isTeam);
    const isTaken = lowest === stack.lanes.at(-1) && stack.platforms.some(isRunOn);
    if (!isTaken && !this.#groups.holds(lowest)) return false;
    this.#hasChoice = !this.#isUnder;
    return this.#hasChoice;
  }

  /** from the top, one that hangs on a platform right after the stack over that */
  #ordered(stacks: readonly BatchStack[]): BatchStack[] {
    const isApart = ({ below }: BatchStack): number => Number(below !== undefined);
    const lower = stacks.filter(({ under }) => under !== undefined);
    for (const { under, on, moves } of lower)
      this.#further.checkBelow(on ?? under!, moves[0]!.ids[0]!, stacks);
    return stacks
      .filter((stack) => !lower.includes(stack))
      .sort((a, b) => this.#top(a) - this.#top(b) || isApart(a) - isApart(b))
      .flatMap((stack) => [
        stack,
        ...lower.filter(({ under, on }) => stack.platforms.includes(on ?? under!)),
      ]);
  }

  /** whether a lane goes below a platform */
  #isLowered(lane: string): boolean {
    return this.#lower.some(({ lanes }) => lanes.includes(lane));
  }

  /** the further platforms of a stack leave those under it */
  #split(stack: BatchStack): BatchStack {
    const { leaving, joining } = this.#asks;
    const stays = (id: string): boolean =>
      !leaving.has(id) && !joining.has(id) && this.#asks.typeOf(id) !== undefined;
    const here = [
      ...stack.lanes.filter(stays),
      ...stack.added.map(({ id }) => id),
      ...stack.moves.flatMap(({ ids }) => ids),
    ];
    return { ...stack, ...this.#further.split(stack.platforms, [...new Set(here)]) };
  }

  /** the lanes that go below a platform get a stack of their own there */
  #hang({ platform, on, lanes, op }: LowerLanes): void {
    for (const id of [on ?? platform, ...lanes]) this.#of(id);
    const move: MoveRequest = {
      kind: "move",
      ids: lanes,
      op,
      hint: { side: "below", anchor: platform },
    };
    const stack = {
      lanes: [],
      platforms: [],
      further: [],
      added: [],
      moves: [move],
      under: platform,
      on,
    };
    this.#all.push(stack);
    this.#asks.join(lanes);
    for (const id of on === undefined ? lanes : [platform, ...lanes]) this.#joined.set(id, stack);
  }

  /** whether a platform of the topology stands right under the stack of a lane that it has, or it or the lane is a grouping, or it is in one: the placement pass moves it then */
  #isStaying(platform: string, lane: string): boolean {
    if (this.#asks.isNew(platform)) return false;
    if (this.#groups.has(platform) || this.#groups.has(lane)) return true;
    if (this.#drawn.isOnTeam(platform)) return true;
    if (this.#asks.isNew(lane) || !this.#drawn.has(lane)) return false;
    const { lanes, platforms } = this.#drawn.of(lane);
    const gap = Box.hundredths(this.#drawn.box(platform).y - this.#drawn.box(lanes.at(-1)!).bottom);
    return platforms.includes(platform) && gap <= MAX_LANE_GAP;
  }

  /** a platform that has no lane comes in as a new one does where a connect names a lane for it that another platform has */
  #arrive(): void {
    const isStanding = (id: string): boolean => !this.#asks.isNew(id) && this.#drawn.has(id);
    const isLane = (id: string): boolean =>
      this.#asks.typeOf(id) === "stream-aligned" && isStanding(id);
    for (const [platform, partners] of this.#asks.partners.all) {
      const { lane } = partners.find((partner) => isLane(partner.lane)) ?? {};
      if (lane === undefined || !isStanding(platform)) continue;
      const isTied = this.#ties
        .all(platform)
        .some((id) => TeamArrangement.isRow(this.#asks.typeOf(id)));
      const { platforms } = this.#drawn.of(lane);
      if (platforms.length === 0 || platforms.includes(platform)) continue;
      if (!isTied && !this.#drawn.isOnTeam(platform)) this.#asks.arrive(platform);
    }
  }

  /** where a stack started; one that the batch starts comes after those, and those that hints open last */
  #top({ lanes, platforms }: BatchStack): number {
    const drawn = [...lanes, ...platforms.filter((id) => !this.#asks.isArriving(id))];
    return Math.min(...drawn.map((id) => this.#drawn.box(id).y), Number.MAX_VALUE);
  }

  #join(lane: NewTeam, stack: OpenStack): void {
    if (this.#joined.has(lane.id)) return;
    stack.added.push(lane);
    this.#joined.set(lane.id, stack);
  }

  /** after the platforms there, but for one that a hint puts left of one of them */
  #add(platform: string, stack: OpenStack, hint?: Anchor): void {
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
  #over({ side, anchor }: Anchor): OpenStack | undefined {
    const isUnder = side === "below" && this.#asks.typeOf(anchor) === "stream-aligned";
    return isUnder ? this.#of(anchor) : undefined;
  }

  /** the stack of a lane or a platform, undefined for one that has none */
  #of(id: string): OpenStack | undefined {
    return this.#joined.get(id) ?? (this.#asks.isArriving(id) ? undefined : this.#stood(id));
  }

  /** the stack a lane or a platform of the drawing stands in or under, whatever became of it */
  #stood(id: string): OpenStack | undefined {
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

  #open(lanes: readonly string[], under: readonly string[], below?: string): OpenStack {
    const { leaving } = this.#asks;
    const platforms = under.filter((id) => !leaving.has(id) && !this.#asks.isArriving(id));
    const stack: OpenStack = { lanes, platforms, further: [], added: [], moves: [], below };
    this.#all.push(stack);
    for (const id of [...lanes, ...platforms]) this.#drawnIn.set(id, stack);
    return stack;
  }

  /** above or below a lane, or right above the platforms, a lane goes into that stack from wherever it stands */
  #move(move: MoveRequest): void {
    const { side, anchor } = move.hint;
    if (move.ids.includes(anchor)) return;
    // with the grouping of lanes goes what stands in it: that is no matter of a stack
    if (move.ids.some((id) => this.#groups.has(id))) return this.#asks.leave(move.ids);
    const over = this.#asks.leaving.has(anchor) ? undefined : this.#of(anchor);
    const isUnder = side === "below" && this.#asks.typeOf(anchor) === "platform";
    // with a platform that comes in for them, the lanes start a stack as new ones do
    const stack = isUnder && this.#hasOwn(move.ids, anchor) ? this.#apart(anchor) : over;
    // a stack that a lane goes from closes up
    const from = move.ids.filter((id) => this.#of(id) !== stack);
    if (stack === undefined) return this.#asks.leave(move.ids);
    const isOver = isUnder && stack === over;
    const last = isOver ? this.#lastPast(anchor, move.ids, stack) : undefined;
    if (isOver && last === undefined) return this.#asks.leave(move.ids);
    const ids = [...move.ids].sort((a, b) => this.#drawn.box(a).y - this.#drawn.box(b).y);
    this.#asks.join(from);
    for (const id of from) this.#joined.set(id, stack);
    stack.moves.push({ ...move, ids, hint: last ?? move.hint });
  }

  /** below a further platform, which stands right of the lowest lane, a lane of its stack goes below that one, where a platform serves both */
  #lastPast(platform: string, ids: readonly string[], stack: OpenStack): Anchor | undefined {
    const last = stack.lanes.findLast((lane) => !ids.includes(lane));
    if (!this.#extensions.further.has(platform) || last === undefined) return undefined;
    const servesAll = (id: string): boolean =>
      [...ids, last].every((lane) => this.#served.lanesOf(id).has(lane));
    return stack.platforms.some(servesAll) ? { side: "below", anchor: last } : undefined;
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
  #isTaken(stack: OpenStack, own: string): boolean {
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
  #apart(anchor: string): OpenStack {
    const stack = this.#below.get(anchor) ?? this.#open([], [], anchor);
    this.#below.set(anchor, stack);
    return stack;
  }

  /** the stack over a platform of the topology that a connect names for the lane */
  #servedIn(lane: string): OpenStack | undefined {
    const platforms = [...this.#asks.services.keys()].filter(
      (platform) => !this.#asks.isArriving(platform) && this.#asks.serves(platform, lane),
    );
    return platforms.flatMap((platform) => this.#of(platform) ?? [])[0];
  }

  /** the stack over a platform that is to serve `lanes` */
  #under(platform: string, lanes: readonly string[]): OpenStack | undefined {
    if (!this.#asks.isArriving(platform)) return this.#of(platform);
    const hint = this.#asks.platforms.find(({ id }) => id === platform)?.hint;
    const stack = this.#overNew(hint, lanes);
    if (stack !== undefined) this.#add(platform, stack, hint);
    return stack;
  }

  #overNew(hint: Anchor | undefined, lanes: readonly string[]): OpenStack | undefined {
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
  #first(lanes: readonly string[]): OpenStack | undefined {
    return lanes.flatMap((lane) => this.#of(lane) ?? [])[0];
  }

  /** the stack of the first of `lanes` that has one, else one without a platform */
  #free(lanes: readonly string[]): OpenStack {
    const main = this.#main();
    return this.#first(lanes) ?? (main.platforms.length === 0 ? main : this.#open([], []));
  }

  /** the stack of a lane or a platform that a new lane works with, or of a lane that shares a team with it */
  #next(lane: string): OpenStack | undefined {
    const { pairs, beside, workingWith } = this.#asks;
    const partners = pairs.flatMap(({ ends }) => (ends.includes(lane) ? ends : []));
    const teams = beside.filter(({ row }) => row === lane).map(({ team }) => team);
    const sharing = beside.filter(({ team }) => teams.includes(team)).map(({ row }) => row);
    const platforms = [...workingWith.all]
      .filter(([, lanes]) => lanes.some((partner) => partner.lane === lane))
      .map(([id]) => id);
    return [...partners, ...platforms, ...sharing].flatMap((id) => this.#of(id) ?? [])[0];
  }

  /** the stack a new lane goes on with: the one the arrangement ends in, else the one over the uppermost platform */
  #main(): OpenStack {
    const drawn = TeamArrangement.of(this.#teams, "lanes");
    const platforms = this.#teams.filter((t) => t.type === "platform");
    const last =
      drawn.members.findLast(({ id }) => !this.#isLower(id)) ??
      platforms.sort((a, b) => drawn.compare(a, b))[0];
    const standing = last && this.#of(last.id);
    const first = this.#all.find(({ below, under }) => below === undefined && under === undefined);
    return standing ?? first ?? this.#open([], []);
  }

  /** whether a lane goes below a platform, or stands there with those that work with that, over none of their own */
  #isLower(lane: string): boolean {
    if (this.#isLowered(lane)) return true;
    const { lanes, platforms } = this.#drawn.of(lane);
    const over = this.#ties.of(lanes[0]!, "above");
    return platforms.length === 0 && over.some((id) => this.#asks.typeOf(id) === "platform");
  }
}
