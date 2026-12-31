/**
 * A stack of lanes drawn in the order a batch leaves it in (stack-order.ts). What stood there
 * keeps its size, its left edge and the gap to the lane it stands next to; what comes in
 * takes the drawing guide's grid (lane-grid.ts). The first lane stays where it is. With the
 * lanes go the teams they are extended over, with the lowest one everything under the stack.
 */
import { cut, SIDE_WORDS } from "@miragon/modeler-operations";
import { TEAM_TYPE_SPECS, type TeamNode } from "@miragon/team-topologies-schema-model";

import { LANE_GAP, STACK_GAP, TeamArrangement } from "./arrangement.js";
import type { BatchStack } from "./batch-stacks.js";
import { Box } from "./box.js";
import type { DrawnStacks } from "./drawn-stacks.js";
import { FLOW_HEIGHT } from "./flow-span.js";
import type { FoundLanes } from "./found-lanes.js";
import type { FurtherPlatforms } from "./further-platforms.js";
import type { HubTeams } from "./hub-teams.js";
import type { LaneAsks } from "./lane-asks.js";
import type { LaneExtensions } from "./lane-extensions.js";
import type { LaneLog } from "./lane-log.js";
import {
  BETWEEN,
  FIRST_LANE,
  GROUP_GAP,
  LaneGrid,
  PLATFORM_HEIGHT,
  TRIANGLE_HEIGHT,
} from "./lane-grid.js";
import type { LaneGroups } from "./lane-groups.js";
import { ListsByKey } from "./lists-by-key.js";
import type { Scene } from "./scene.js";
import type { ServedLanes } from "./served-lanes.js";
import type { StackRow } from "./stack-rows.js";
import type { Ties } from "./ties.js";

/** how far a platform may stand below the lanes for its triangle to lie on both, a pixel at least */
const REACH = TRIANGLE_HEIGHT - 2;

export class StackDrawing {
  readonly #scene: Scene;
  readonly #drawn: DrawnStacks;
  readonly #asks: LaneAsks;
  readonly #ties: Ties;
  readonly #served: ServedLanes;
  readonly #extensions: LaneExtensions;
  readonly #before: LaneExtensions;
  readonly #log: LaneLog;
  readonly #groups: LaneGroups;
  readonly #further: FurtherPlatforms;
  readonly #hubs: HubTeams;
  readonly #grids = new Map<string, LaneGrid>();
  /** that of the lanes over it, by a platform */
  readonly #over = new Map<string, LaneGrid>();
  /** the grid of its stack, by a lane it has drawn */
  readonly grids: ReadonlyMap<string, LaneGrid> = this.#grids;

  constructor(found: FoundLanes) {
    this.#scene = found.scene;
    this.#drawn = found.drawn;
    this.#asks = found.asks;
    this.#ties = found.ties;
    this.#served = found.served;
    this.#extensions = found.extensions;
    this.#before = found.extensionsBefore;
    this.#log = found.log;
    this.#groups = found.groups;
    this.#further = found.further;
    this.#hubs = found.hubs;
  }

  draw(stack: BatchStack, rows: readonly StackRow[]): void {
    if (this.#isStarting(stack)) {
      this.#hangOthers();
      this.#drawFlow(stack);
    }
    if (stack.on !== undefined) this.#hang(stack.under!, stack.on);
    const standing = rows.filter(({ id }) => this.#stands(id)).map(({ id }) => id);
    const grid = this.#grid(standing, stack, rows.length);
    for (const id of stack.platforms) this.#over.set(id, grid);
    if (rows.length === 0) return this.#drawPlatforms(stack, grid, rows);
    for (const { id } of rows) this.#grids.set(id, grid);
    const first = standing[0] ?? stack.lanes[0];
    const moved = first === undefined ? 0 : this.#moved(first);
    const at = this.#drawLanes(stack, rows, grid);
    const lowest = stack.lanes.at(-1);
    if (lowest !== undefined)
      this.#lowerUnder(stack, rows, at.bottom - this.#drawn.box(lowest).bottom - moved);
    if (stack.under !== undefined) this.#makeRoom(stack.on ?? stack.under, at.bottom);
    this.#fitPlatforms(stack, rows);
    this.#drawPlatforms(stack, grid, rows);
  }

  /** whether the batch starts a stack below all there are */
  #isStarting({ lanes, platforms, under }: BatchStack): boolean {
    const isStanding = platforms.some((id) => !this.#asks.isArriving(id));
    return lanes.length === 0 && !isStanding && under === undefined;
  }

  /** the new platforms that work with one there is take the place right below that before a stack starts there */
  #hangOthers(): void {
    for (const { id } of this.#asks.platforms) {
      const on = this.#asks.overNew(id);
      if (on === undefined || !this.#scene.isPlaced(on)) continue;
      const { x, bottom } = this.#scene.box(on);
      const { width, height } = TEAM_TYPE_SPECS.platform.defaultSize;
      const place = { x, y: bottom, width, height: STACK_GAP + height };
      if (this.#scene.hits(place, this.#isTeam).length === 0) this.#hang(id, on);
    }
  }

  /** a new platform right below the one it works with, for the lanes that work with it */
  #hang(platform: string, on: string): void {
    const { x, bottom } = this.#scene.box(on);
    const { defaultSize } = TEAM_TYPE_SPECS.platform;
    this.#scene.put(platform, { x, y: LaneGrid.top(bottom, STACK_GAP), ...defaultSize });
    this.#over.set(platform, this.#over.get(on)!);
    this.#log.did(platform, `placed ${cut(platform)} below ${cut(on)}`);
  }

  /** how far a stack above it has moved the stack of a lane already: a lane that went tells it by what stood over it */
  #moved(lane: string): number {
    const isGone =
      !this.#scene.isPlaced(lane) || !this.#stands(lane) || this.#asks.leaving.has(lane);
    const at = isGone ? this.#drawn.nearest(lane, "above") : lane;
    if (at === undefined || !this.#scene.isPlaced(at)) return 0;
    return this.#scene.box(at).y - this.#drawn.box(at).y;
  }

  /** whether a lane stood in its stack before */
  #stands(id: string): boolean {
    return !this.#asks.isNew(id) && !this.#asks.joining.has(id);
  }

  /** the lanes from the top; the lowest one's box */
  #drawLanes(stack: BatchStack, rows: readonly StackRow[], grid: LaneGrid): Box {
    const top = this.#top(stack, rows);
    // as they were drawn: a new lane may have the place of one by now, and one in it may have gone
    const inside = (id: string): string[] =>
      this.#asks.isNew(id)
        ? []
        : this.#drawn.inside(id).filter((team) => this.#scene.isPlaced(team));
    const along = rows.map(({ id }) => [
      id,
      ...inside(id),
      ...this.#under(id),
      ...this.#ties.of(id, "right").filter((team) => this.#isParted(team)),
    ]);
    let upper: Box | undefined;
    for (const [i, row] of rows.entries()) {
      const y = upper === undefined ? top : Box.hundredths(upper.bottom + row.gap);
      if (this.#asks.isNew(row.id)) {
        const { height } = FIRST_LANE;
        this.#scene.put(row.id, { x: grid.x, y, width: grid.width, height });
        this.#log.did(row.id, `placed ${cut(row.id)} ${this.#where(stack, rows, i)}`);
      } else if (this.#stands(row.id)) {
        const by = y - this.#scene.box(row.id).y;
        for (const id of along[i]!) this.#lower(id, by);
      } else
        this.#join(
          row.id,
          along[i]!,
          new Box({ ...this.#scene.box(row.id), x: grid.x, y, width: grid.width }),
        );
      upper = this.#scene.box(row.id);
    }
    return upper!;
  }

  /** a lane from elsewhere takes the width of the stack, but for what stands in it */
  #join(lane: string, along: readonly string[], to: Box): void {
    const was = this.#scene.box(lane);
    for (const id of along)
      this.#scene.put(id, this.#scene.box(id).shifted(to.x - was.x, to.y - was.y));
    const isAlone = along.length === 1;
    const width = isAlone ? to.width : Math.max(was.width, to.width);
    this.#scene.put(lane, { ...to, width });
  }

  /** whether a further platform has lost the lanes that it stood under */
  #isParted(id: string): boolean {
    return this.#before.further.has(id) && !this.#extensions.further.has(id);
  }

  #under(lane: string): string[] {
    return this.#extensions.under(lane).map((team) => team.id);
  }

  #where({ below, under }: BatchStack, rows: readonly StackRow[], at: number): string {
    const [upper, lower] = [rows[at - 1], rows[at + 1]];
    const over = upper?.id ?? under ?? below;
    if (over !== undefined) return `below ${cut(over)}`;
    if (lower !== undefined) return `above ${cut(lower.id)}`;
    const others = this.#allLanes().filter(({ id }) => id !== rows[at]!.id);
    return others.length > 0 ? "in a stack of its own" : "as the first lane";
  }

  /** where the first lane stands: where the upper one of those that stay did, else in the place of those that went */
  #top({ lanes, platforms, under }: BatchStack, rows: readonly StackRow[]): number {
    if (under !== undefined) return LaneGrid.top(this.#scene.box(under).bottom, STACK_GAP);
    const standing = rows.filter(({ id }) => this.#stands(id));
    if (standing.length > 0) return Math.min(...standing.map(({ id }) => this.#scene.box(id).y));
    const [gone] = lanes;
    if (gone !== undefined) return this.#drawn.box(gone).y + this.#moved(gone);
    const platform = platforms.find((id) => !this.#asks.isArriving(id));
    if (platform === undefined) return this.#topOfNew(FIRST_LANE.y);
    let over = this.#drawn.nearest(platform, "above");
    while (over !== undefined && !this.#scene.isPlaced(over))
      over = this.#drawn.nearest(over, "above");
    const start = Math.round(this.#scene.box(platform).y - STACK_GAP - FIRST_LANE.height);
    if (over === undefined) return start;
    const gap = this.#asks.typeOf(over) === "platform" ? GROUP_GAP : STACK_GAP;
    return Math.max(start, Math.round(this.#scene.box(over).bottom + gap));
  }

  /** where a stack that the batch starts begins: below all there are, `first` where there is none, and under the flows */
  #topOfNew(first: number): number {
    // but for a platform that comes in later
    const platforms = this.#ofType("platform").filter(
      ({ id }) => !this.#asks.isArriving(id) || this.#scene.given.has(id),
    );
    const rows = [...this.#ofType("stream-aligned"), ...platforms];
    const lowest = Box.around(rows.map((t) => Box.of(t)))?.bottom;
    const flows = this.#scene.shapes("flow").map((box) => Math.round(box.bottom + STACK_GAP));
    return Math.max(lowest === undefined ? first : Math.round(lowest + GROUP_GAP), ...flows);
  }

  /** the flow that a hint puts over a stack which the batch starts: as far below the others as the stack is, which goes under it */
  #drawFlow({ added, below }: BatchStack): void {
    const flow = [...this.#asks.others.values()].find(
      ({ id, hint }) =>
        this.#asks.isFlow(id) &&
        (hint?.side === "above"
          ? added.some((lane) => lane.id === hint.anchor)
          : hint?.side === "below" && id === below),
    );
    if (flow === undefined) return;
    const { id, hint } = flow;
    const y = this.#topOfNew(FIRST_LANE.y - STACK_GAP - FLOW_HEIGHT);
    this.#scene.put(id, { x: FIRST_LANE.x, y, width: FIRST_LANE.width, height: FLOW_HEIGHT });
    this.#log.did(id, `placed ${cut(id)} ${SIDE_WORDS[hint!.side]} ${cut(hint!.anchor)}`);
  }

  /** the grid of the stack, else of the lanes there are, over the platform under it; `count`: how many lanes it is for */
  #grid(standing: readonly string[], stack: BatchStack, count: number): LaneGrid {
    const over = stack.under === undefined ? undefined : this.#over.get(stack.under);
    if (over !== undefined) return over;
    if (standing.length > 0)
      return this.#gridOf(standing.map((id) => this.#scene.team(id)!)).endingAt(
        this.#endOver(stack),
      );
    const under = stack.platforms.find((id) => !this.#asks.isArriving(id));
    const lanes = this.#allLanes();
    const { x, width } = lanes.length > 0 ? this.#before.grid(lanes) : FIRST_LANE;
    if (under === undefined) return new LaneGrid(x, width);
    const platform = this.#scene.box(under);
    const y = this.#top(stack, []);
    const height = count * (FIRST_LANE.height + LANE_GAP);
    // from its left edge, else up to its right one, else as wide as it is: not across another stack
    const grids = [
      new LaneGrid(Math.round(platform.x), width),
      new LaneGrid(Math.round(platform.right - width), width),
      new LaneGrid(Math.round(platform.x), Math.round(platform.width)),
    ];
    const isOther = (id: string): boolean =>
      !stack.platforms.includes(id) &&
      TeamArrangement.isRow(this.#asks.typeOf(id)) &&
      !this.#groups.has(id);
    const isFree = (grid: LaneGrid): boolean =>
      this.#scene.hits({ x: grid.x, y, width: grid.width, height }, isOther).length === 0;
    return grids.find(isFree) ?? grids[0]!;
  }

  /**
   * The lanes' own numbers where they stand on their grid but for the decimals that a person's
   * hand left. They end where most of them do: one that is wider alone may have the end that it
   * had over a team. The lowest has what is under it there, which stays under a new one too.
   */
  #gridOf(lanes: readonly TeamNode[]): LaneGrid {
    const grid = this.#before.grid(lanes).endingAt(this.#sharedEnd(lanes));
    const alike = lanes.find(
      ({ position, size }) =>
        Math.abs(position.x - grid.x) < 1 && Math.abs(size.width - grid.width) < 1,
    );
    return alike === undefined ? grid : new LaneGrid(alike.position.x, alike.size.width);
  }

  /** where most of the lanes end that have no team under their end, further out where as many do there; undefined where each ends elsewhere, or the lowest does */
  #sharedEnd(lanes: readonly TeamNode[]): number | undefined {
    const ends = new ListsByKey<number>();
    const plain = lanes.filter(({ id }) => this.#before.reached(id).length === 0).map(Box.of);
    for (const { right } of plain) ends.add(String(Math.round(right)), right);
    const [most] = [...ends.all]
      .map(([, alike]) => alike)
      .sort((a, b) => b.length - a.length || b[0]! - a[0]!);
    const end = most === undefined || most.length === 1 ? undefined : Math.max(...most);
    const lowest = plain.sort((a, b) => b.y - a.y)[0];
    return end !== undefined && lowest!.right <= end ? end : undefined;
  }

  /** the lanes of all stacks: a grouping of them is none */
  #allLanes(): TeamNode[] {
    return this.#ofType("stream-aligned").filter(({ id }) => !this.#groups.has(id));
  }

  /**
   * Where the lanes end that reach over the first platform alone, once one that stood beside it
   * under all lanes is a further one: over the end of the first, unless the two shared the width
   */
  #endOver({ platforms, further }: BatchStack): number | undefined {
    const first = platforms.find((id) => !this.#asks.isArriving(id));
    if (first === undefined) return undefined;
    const box = this.#drawn.box(first);
    const isBeside = (id: string): boolean =>
      !this.#asks.isArriving(id) &&
      !this.#extensions.further.has(id) &&
      this.#drawn.box(id).width < box.width;
    return further.some(isBeside) ? box.right : undefined;
  }

  readonly #isTeam = (id: string): boolean =>
    this.#scene.kindOf(id) === "team" && !this.#groups.has(id);

  #ofType(type: TeamNode["type"]): TeamNode[] {
    return this.#scene.teams().filter((team) => team.type === type);
  }

  /** moves what still stands there, and is not to go elsewhere */
  #lower(id: string, by: number): void {
    const isGoing = this.#asks.leaving.has(id) || this.#asks.isArriving(id);
    if (Box.hundredths(by) === 0 || !this.#scene.isPlaced(id) || isGoing) return;
    this.#scene.put(id, this.#scene.box(id).movedBy({ dx: 0, dy: by }));
  }

  /** what lies under the lanes goes as far as the lowest of them, but for the teams at the lanes */
  #lowerUnder(stack: BatchStack, rows: readonly StackRow[], by: number): void {
    const lanes = new Set(stack.lanes);
    const isAtLanes = (id: string): boolean =>
      this.#ties.all(id).some((other) => lanes.has(other) && this.#scene.isPlaced(other));
    // a further platform that has lost all of its lanes goes along, but not onto a team at the others
    const isHemmed = (id: string): boolean => {
      if (!this.#before.further.has(id) || !this.#scene.isPlaced(id)) return false;
      const box = this.#scene.box(id);
      const way = { ...box, y: box.y + by, height: Math.max(-by, 0) };
      return this.#scene.hits(way, (other) => this.#isTeam(other) && isAtLanes(other)).length > 0;
    };
    // a platform that has a triangle into another lane as well takes that not along
    const isOwn = (id: string): boolean =>
      this.#asks.joining.has(id) ||
      lanes.has(id) ||
      (!stack.platforms.includes(id) && (isAtLanes(id) || isHemmed(id)));
    const parted = stack.lanes
      .flatMap((lane) => this.#before.under(lane).map(({ id }) => id))
      .filter((id) => this.#isParted(id) && !isOwn(id) && this.#onEnd(id).length === 0);
    const under = new Set([...this.#drawn.under(stack.lanes.at(-1)!, isOwn), ...parted]);
    if (by < 0 && this.#isBlocked(under, rows, by)) return;
    for (const id of under) this.#lower(id, by);
    if (by > 0) for (const id of under) this.#lowerBeside(id, by);
  }

  /** a further platform that works with one of the first goes down with that, where the two would not stand side by side any more */
  #lowerBeside(platform: string, by: number): void {
    if (this.#asks.typeOf(platform) !== "platform" || !this.#scene.isPlaced(platform)) return;
    const { y } = this.#scene.box(platform);
    for (const id of this.#ties.of(platform, "right"))
      if (this.#extensions.further.has(id) && this.#scene.box(id).bottom <= y) this.#lower(id, by);
  }

  /**
   * Whether a first platform may not come up: a team that runs on it would stand level with a lane that
   * reaches over a further one, and neither could go past the other, or it would come into the grouping
   * around a further one, which reaches as far down as that
   */
  #isBlocked(under: ReadonlySet<string>, rows: readonly StackRow[], by: number): boolean {
    const over = rows.filter(({ id }) => this.#further.at(id).under.length > 0);
    if (over.length === 0) return false;
    const lanes = over.map(({ id }) => this.#scene.box(id));
    const reaches = over.flatMap(({ id: lane }) => {
      const grouped = this.#further.at(lane).under.filter((id) => this.#groups.holds(id));
      // where it stands under that lane once it has its place
      const y = this.#scene.box(lane).bottom + STACK_GAP;
      return grouped.map((id) => y + this.#scene.box(id).height);
    });
    const reach = Math.max(...reaches);
    const first = [...under].filter((id) => !this.#extensions.further.has(id));
    const isInto = (id: string): boolean =>
      this.#asks.typeOf(id) === "platform" && this.#scene.box(id).y + by < reach;
    // one that hangs under its lane too gets as high as the room there is (lane-unders.ts), if that is enough
    const isHanging = (id: string): boolean => {
      const { type, size } = this.#scene.team(id)!;
      const { height } = size;
      const least = TEAM_TYPE_SPECS[type].minSize.height;
      return this.#hubs.of(id)?.under !== undefined && height + by >= Math.min(least, height);
    };
    return (
      first.some(isInto) ||
      first
        .flatMap((id) => this.#onEnd(id).filter((team) => !isHanging(team)))
        .map((id) => this.#scene.box(id).movedBy({ dx: 0, dy: by }))
        .some((box) => lanes.some((lane) => box.isLevel(lane)))
    );
  }

  /** the teams that run on a platform, over the end of it */
  #onEnd(platform: string): string[] {
    const isOn = (id: string): boolean =>
      this.#scene.isPlaced(id) && !TeamArrangement.isRow(this.#asks.typeOf(id));
    return this.#ties.of(platform, "above").filter(isOn);
  }

  /** what stands under a platform goes as far down as the lanes that come in there, which end at `bottom` */
  #makeRoom(platform: string, bottom: number): void {
    if (this.#asks.isArriving(platform)) return;
    const isOwn = (id: string): boolean => this.#asks.joining.has(id);
    const by = bottom - this.#scene.box(platform).bottom;
    for (const id of this.#drawn.under(platform, isOwn)) this.#lower(id, by);
  }

  /** where what stands over these platforms of a stack ends: the lowest lane, a team between it and one of them, or a lane there is room for */
  #bottomOver(stack: BatchStack, rows: readonly StackRow[], platforms: readonly string[]): number {
    const lowest = rows.at(-1)?.id;
    if (lowest === undefined) return this.#top(stack, []) + FIRST_LANE.height;
    const isBetween = this.#hubs.over(platforms).includes(lowest);
    return this.#scene.box(lowest).bottom + (isBetween ? BETWEEN : 0);
  }

  /**
   * The platform over which a first lane comes in makes room for more of them. Those that served
   * nobody come up to the lanes they are to serve, where their triangles would not reach them. One
   * goes down where a team comes between it and the lowest lane, and up again without that.
   */
  #fitPlatforms(stack: BatchStack, rows: readonly StackRow[]): void {
    const standing = stack.platforms.filter((id) => !this.#asks.isArriving(id));
    if (standing.length === 0) return;
    const done = new Set<string>();
    for (const platform of standing) {
      const { x, y, width } = this.#scene.box(platform);
      const bottom = this.#bottomOver(stack, rows, [platform]);
      const by = Math.round(bottom + STACK_GAP) - y;
      const isServing =
        this.#asks.services.has(platform) && this.#served.lanesOf(platform).size === 0;
      const isFar =
        y - bottom > REACH &&
        (isServing || this.#isFreed(stack, platform, y - bottom)) &&
        this.#scene.hits({ x, y: bottom, width, height: y - bottom }, this.#isTeam).length === 0;
      const isPushed =
        stack.lanes.length === 0
          ? platform === standing[0]
          : this.#hubs.over([platform]).includes(rows.at(-1)!.id);
      if (!isFar && !(by > 0 && isPushed)) continue;
      const under = this.#drawn.under(platform, () => false);
      // as they were drawn: the platform may lie on a team by the lanes now
      const within = this.#drawn.inside(platform);
      for (const id of [platform, ...within, ...under]) {
        if (!done.has(id)) this.#lower(id, by);
        done.add(id);
      }
    }
  }

  /** whether a team under the end of a lane stood in the `room` over a platform */
  #isFreed({ lanes }: BatchStack, platform: string, room: number): boolean {
    const { x, y, width } = this.#drawn.box(platform);
    const over = { x, y: y - room, width, height: room };
    const isIn = (team: TeamNode): boolean =>
      !TeamArrangement.isRow(team.type) && Box.of(team).overlaps(over);
    return lanes.some((lane) => this.#before.under(lane).some(isIn));
  }

  /**
   * Those that come in, in a row; one that the lanes do not reach is a further one of the same
   * lanes (further-platforms.ts). Without a lane there is room for the first.
   */
  #drawPlatforms(stack: BatchStack, grid: LaneGrid, rows: readonly StackRow[]): void {
    const added = stack.platforms.filter((id) => this.#asks.isArriving(id));
    const lowest = rows.at(-1)?.id;
    const bottom = this.#bottomOver(stack, rows, stack.platforms);
    const where =
      lowest === undefined ? "with room for the first lane above" : `under ${cut(lowest)}`;
    const { width } = TEAM_TYPE_SPECS.platform.defaultSize;
    const sizes = added.map((id) =>
      this.#asks.isNew(id) ? { width, height: PLATFORM_HEIGHT } : this.#scene.box(id).size,
    );
    const row = grid.platformRow(sizes, bottom);
    const isTeam = (id: string): boolean =>
      this.#scene.kindOf(id) === "team" && !added.includes(id) && !this.#groups.has(id);
    // one that stands, or a team of another type, is there: the placement pass finds the next place
    if (row.some((box) => this.#scene.hits(box, isTeam).length > 0)) return;
    for (const [i, box] of row.entries()) {
      if (!grid.isOver(box)) {
        const lanes = this.#asks.partners.of(added[i]!).map(({ lane }) => lane);
        this.#further.add(
          added[i]!,
          rows.map(({ id }) => id).filter((id) => lanes.includes(id)),
        );
        continue;
      }
      this.#scene.put(added[i]!, box);
      const verb = this.#asks.isNew(added[i]!) ? "placed" : "moved";
      this.#log.did(added[i]!, `${verb} ${cut(added[i]!)} ${where}`);
    }
  }
}
