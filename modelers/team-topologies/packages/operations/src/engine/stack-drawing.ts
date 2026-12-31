/**
 * A stack of lanes drawn in the order a batch leaves it in (stack-order.ts). What stood there
 * keeps its size, its left edge and the gap to the lane it stands next to; what comes in
 * takes the drawing guide's grid (lane-grid.ts). The first lane stays where it is. With the
 * lanes go the teams they are extended over, with the lowest one everything under the stack.
 */
import { cut, type EngineRefusal, SIDE_WORDS } from "@miragon/modeler-operations";
import {
  INTERACTION_MODE_SPECS,
  TEAM_TYPE_SPECS,
  type TeamNode,
} from "@miragon/team-topologies-schema-model";

import { LANE_GAP, STACK_GAP, TeamArrangement } from "./arrangement.js";
import type { BatchStack } from "./batch-stacks.js";
import { Box } from "./box.js";
import type { DrawnStacks } from "./drawn-stacks.js";
import { FLOW_HEIGHT } from "./flow-span.js";
import type { FoundLanes } from "./found-lanes.js";
import type { LaneAsks } from "./lane-asks.js";
import type { LaneExtensions } from "./lane-extensions.js";
import type { LaneLog } from "./lane-log.js";
import { FIRST_LANE, GROUP_GAP, LaneGrid, PLATFORM_HEIGHT } from "./lane-grid.js";
import type { LaneGroups } from "./lane-groups.js";
import { ListsByKey } from "./lists-by-key.js";
import { MODELER } from "./modeler.js";
import { RequestRefusals } from "./requests.js";
import type { Scene } from "./scene.js";
import type { ServedLanes } from "./served-lanes.js";
import type { StackRow } from "./stack-rows.js";
import type { Ties } from "./ties.js";

/** how far a platform may stand below the lanes for its triangle to lie on both, a pixel at least */
const REACH = INTERACTION_MODE_SPECS["x-as-a-service"].defaultSize.height - 2;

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
  readonly #grids = new Map<string, LaneGrid>();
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
  }

  draw(stack: BatchStack, rows: readonly StackRow[]): void {
    this.#drawFlow(stack);
    if (rows.length === 0) return this.#drawPlatforms(stack, this.#grid([], stack, 0), undefined);
    const standing = rows.filter(({ id }) => this.#stands(id)).map(({ id }) => id);
    const grid = this.#grid(standing, stack, rows.length);
    for (const { id } of rows) this.#grids.set(id, grid);
    const first = standing[0] ?? stack.lanes[0];
    const moved = first === undefined ? 0 : this.#moved(first);
    const at = this.#drawLanes(stack, rows, grid);
    const lowest = stack.lanes.at(-1);
    if (lowest !== undefined)
      this.#lowerUnder(stack, at.bottom - this.#drawn.box(lowest).bottom - moved);
    this.#fitPlatforms(stack, at.bottom);
    this.#drawPlatforms(stack, grid, rows.at(-1)!.id);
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
    // read before the first of them moves
    const along = rows.map(({ id }) => [id, ...this.#scene.inside(id), ...this.#under(id)]);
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

  #under(lane: string): string[] {
    return this.#extensions.under(lane).map((team) => team.id);
  }

  #where({ below }: BatchStack, rows: readonly StackRow[], at: number): string {
    const [upper, lower] = [rows[at - 1], rows[at + 1]];
    const over = upper?.id ?? below;
    if (over !== undefined) return `below ${cut(over)}`;
    if (lower !== undefined) return `above ${cut(lower.id)}`;
    const others = this.#allLanes().filter(({ id }) => id !== rows[at]!.id);
    return others.length > 0 ? "in a stack of its own" : "as the first lane";
  }

  /** where the first lane stands: where the upper one of those that stay did, else in the place of those that went */
  #top({ lanes, platforms }: BatchStack, rows: readonly StackRow[]): number {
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
  #drawFlow({ lanes, platforms, added, below }: BatchStack): void {
    if (lanes.length > 0 || platforms.some((id) => !this.#asks.isArriving(id))) return;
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
    if (standing.length > 0) return this.#gridOf(standing.map((id) => this.#scene.team(id)!));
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
    const plain = lanes.filter(({ id }) => this.#before.under(id).length === 0).map(Box.of);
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
  #lowerUnder(stack: BatchStack, by: number): void {
    const lanes = new Set(stack.lanes);
    const isAtLanes = (id: string): boolean => this.#ties.all(id).some((other) => lanes.has(other));
    // a platform that has a triangle into another lane as well takes that not along
    const isOwn = (id: string): boolean =>
      this.#asks.joining.has(id) ||
      lanes.has(id) ||
      (!stack.platforms.includes(id) && isAtLanes(id));
    for (const id of this.#drawn.under(stack.lanes.at(-1)!, this.#ties, isOwn)) this.#lower(id, by);
  }

  /**
   * The platform over which a first lane comes in makes room for more of them. Those that served
   * nobody come up to the lanes they are to serve, where their triangles would not reach them.
   */
  #fitPlatforms({ lanes, platforms }: BatchStack, bottom: number): void {
    const isTeam = (id: string): boolean =>
      this.#scene.kindOf(id) === "team" && !this.#groups.has(id);
    const standing = platforms.filter((id) => !this.#asks.isArriving(id));
    const done = new Set<string>();
    for (const platform of standing) {
      const { x, y, width } = this.#scene.box(platform);
      const by = Math.round(bottom + STACK_GAP) - y;
      const isFar =
        y - bottom > REACH &&
        this.#asks.services.has(platform) &&
        this.#served.lanesOf(platform).size === 0 &&
        this.#scene.hits({ x, y: bottom, width, height: y - bottom }, isTeam).length === 0;
      const isFirst = platform === standing[0] && by > 0 && lanes.length === 0;
      if (!isFar && !isFirst) continue;
      const under = this.#drawn.under(platform, this.#ties, () => false);
      for (const id of [platform, ...this.#scene.inside(platform), ...under]) {
        if (!done.has(id)) this.#lower(id, by);
        done.add(id);
      }
    }
  }

  /**
   * Those that come in, in a row; next to one that stands there is no place that the lanes reach,
   * nor over one that serves them. Without a lane there is room for the first
   */
  #drawPlatforms(stack: BatchStack, grid: LaneGrid, lowest: string | undefined): void {
    const added = stack.platforms.filter((id) => this.#asks.isArriving(id));
    const standing = stack.platforms.find((id) => !added.includes(id));
    if (added.length === 0) return;
    const bottom =
      lowest === undefined
        ? this.#top(stack, []) + FIRST_LANE.height
        : this.#scene.box(lowest).bottom;
    const where =
      lowest === undefined ? "with room for the first lane above" : `under ${cut(lowest)}`;
    const { width } = TEAM_TYPE_SPECS.platform.defaultSize;
    const sizes = added.map((id) =>
      this.#asks.isNew(id) ? { width, height: PLATFORM_HEIGHT } : this.#scene.box(id).size,
    );
    const row = grid.platformRow(sizes, bottom);
    if (standing !== undefined && !this.#isFurther(standing, stack, row))
      throw this.#noRoom(added[0]!, standing);
    const isTeam = (id: string): boolean =>
      this.#scene.kindOf(id) === "team" && !added.includes(id) && !this.#groups.has(id);
    // a team of another type stands there: the placement pass finds the next place
    if (row.some((box) => this.#scene.hits(box, isTeam).length > 0)) return;
    for (const [i, box] of row.entries()) {
      if (!grid.isOver(box)) throw this.#noRoom(added[i]!, added[0]!);
      this.#scene.put(added[i]!, box);
      const verb = this.#asks.isNew(added[i]!) ? "placed" : "moved";
      this.#log.did(added[i]!, `${verb} ${cut(added[i]!)} ${where}`);
    }
  }

  /** whether a platform serves none of the lanes, and stands below the row that comes in under them */
  #isFurther(platform: string, { lanes }: BatchStack, row: readonly Box[]): boolean {
    const { y } = this.#scene.box(platform);
    const serves = this.#served.lanesOf(platform);
    return (
      !lanes.some((lane) => serves.has(lane)) && row.every(({ bottom }) => bottom + LANE_GAP <= y)
    );
  }

  #noRoom(platform: string, other: string): EngineRefusal {
    const [request] = this.#asks.services.get(platform) ?? [];
    const what =
      `${cut(other)} stands under the lanes, which leaves ${cut(platform)} no room beside it there; ` +
      `a person makes ${cut(other)} narrower in ${MODELER}, or ${cut(platform)} serves lanes of its own`;
    return new RequestRefusals(request).refusal("no-room", what, "model", {
      ids: [platform, other],
    });
  }
}
