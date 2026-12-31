/**
 * The places of all teams in a redraw in lanes, on the drawing guide's grid (lane-grid.ts): the
 * lanes in their order (lane-order.ts), the platforms in a row below them and what stands under
 * those (redrawn-rows.ts), the teams under an extension of a lane (lane-extensions.ts), and those
 * at the sides (redrawn-sides.ts).
 */
import type { Rect } from "@miragon/modeler-operations";
import { TEAM_TYPE_SPECS, type TeamNode } from "@miragon/team-topologies-schema-model";
import { MAX_LANE_GAP } from "@miragon/team-topologies-schema-model/interactions";

import { SIDE_GAP, STACK_GAP } from "./arrangement.js";
import { Box } from "./box.js";
import { LaneExtensions } from "./lane-extensions.js";
import { BETWEEN, LaneGrid } from "./lane-grid.js";
import type { LaneOrder } from "./lane-order.js";
import type { LowerRow, RedrawnRows } from "./redrawn-rows.js";
import { RedrawnSides } from "./redrawn-sides.js";
import { Sheet } from "./sheet.js";
import type { Ties } from "./ties.js";

/** a lane, its top, and the teams under its extension, left to right */
export interface PlannedLane {
  readonly team: TeamNode;
  readonly y: number;
  readonly isApart: boolean;
  readonly under: readonly TeamNode[];
}

/** what a plan is made of; `widths`: how wide the platforms have to be that end before a team over them */
export interface Planned {
  readonly nodes: readonly TeamNode[];
  readonly ties: Ties;
  readonly rows: RedrawnRows;
  readonly order: LaneOrder;
  readonly widths: ReadonlyMap<string, number>;
}

export class LanePlan {
  readonly #teams: ReadonlyMap<string, TeamNode>;
  readonly #ties: Ties;
  readonly #rows: RedrawnRows;
  readonly #widths: ReadonlyMap<string, number>;
  readonly #sheet = new Sheet(new Map());
  /** what no team under an extension stands on */
  readonly #kept = new Sheet(new Map());
  /** where the lanes over a further platform end, by that */
  readonly #ends = new Map<string, number>();
  readonly #grid: LaneGrid;
  /** those over the platforms */
  readonly lanes: readonly PlannedLane[];

  constructor({ nodes, ties, rows, order, widths }: Planned) {
    this.#teams = new Map(nodes.map((team) => [team.id, team]));
    this.#ties = ties;
    this.#rows = rows;
    this.#widths = widths;
    this.lanes = this.#lanesOver(order);
    this.#grid = this.#drawPlatforms(this.#bottomOver());
    this.#drawLower();
    const lower = rows.lower.flatMap(({ team }) => {
      const { id } = team;
      if (!this.#isLane(id) || !this.#sheet.has(id)) return [];
      return [{ team, y: this.at(id).y, isApart: false, under: rows.extensions.under(id) }];
    });
    // from the lowest: a longer lane below keeps what goes under the ones above it off its end
    for (const lane of [...this.lanes, ...lower].reverse()) this.#drawLane(lane);
    // and what stands under a further platform
    this.#drawLower();
    new RedrawnSides(nodes, ties, rows).draw(this.#sheet, this.lanes.at(-1)?.team.id);
  }

  at(team: string): Box {
    return this.#sheet.at(team);
  }

  /** how wide each platform has to be that ends before a team over it */
  get short(): ReadonlyMap<string, number> {
    const platforms = [...this.#teams.values()].filter(({ type }) => type === "platform");
    return new Map(
      platforms.flatMap(({ id }) => {
        const { x, right } = this.at(id);
        const end = Math.max(
          right,
          ...this.#rows.teamsOver(id).map((team) => this.at(team.id).right),
        );
        return end > right ? [[id, Box.hundredths(end - x)]] : [];
      }),
    );
  }

  #isLane(id: string): boolean {
    return this.#teams.get(id)!.type === "stream-aligned";
  }

  #isPlatform(id: string): boolean {
    return this.#teams.get(id)!.type === "platform";
  }

  /** whether a team under the end of a lane runs on a platform of the row, and so stands between the two */
  #hasBetween(lane: string): boolean {
    const isOn = ({ id }: TeamNode): boolean =>
      this.#rows.platforms.some((platform) => this.#ties.of(id, "below").includes(platform.id));
    return this.#rows.extensions.under(lane).some(isOn);
  }

  /** where what stands over the platforms ends: the lowest lane, or a team between that and them */
  #bottomOver(): number {
    const lowest = this.lanes.at(-1);
    if (lowest === undefined)
      return Math.min(...this.#rows.platforms.map(({ position }) => position.y)) - STACK_GAP;
    const { team, y } = lowest;
    return y + team.size.height + (this.#hasBetween(team.id) ? BETWEEN : 0);
  }

  #lanesOver(order: LaneOrder): PlannedLane[] {
    const { lanes, extensions } = this.#rows;
    let y = Math.min(...lanes.map((t) => t.position.y));
    const rows = order.rows(lanes);
    return rows.map(({ team, gap, isApart }, i) => {
      // a team between the lane above and the platform needs the room of two lanes, or of one further down
      const isWide = i === rows.length - 1 && i > 0 && this.#hasBetween(rows[i - 1]!.team.id);
      const top = LaneGrid.top(y, isWide ? Math.max(gap, MAX_LANE_GAP) : gap);
      y = top + team.size.height;
      return { team, y: top, isApart, under: extensions.under(team.id) };
    });
  }

  /**
   * The platforms of the row as they stand, from the left; where one that serves a lane would not
   * reach under them, those that do go first. The grid of the lanes, wider where one still
   * would not.
   */
  #drawPlatforms(bottom: number): LaneGrid {
    const { platforms, extensions } = this.#rows;
    const grid = extensions.grid(
      [...this.#teams.values()].filter(({ type }) => type === "stream-aligned"),
    );
    const serves = ({ id }: TeamNode): boolean =>
      this.#ties.of(id, "above").some((other) => this.#isLane(other));
    const row = (order: readonly TeamNode[], on: LaneGrid): [TeamNode, Box][] => {
      const boxes = on.platformRow(
        order.map((team) => ({ ...team.size, width: this.#widthOf(team) })),
        bottom,
      );
      return order.map((t, i) => [t, boxes[i]!]);
    };
    // where the last one that serves a lane reaches under them, so do those before it
    const beyond = (order: readonly TeamNode[]): Box | undefined => {
      const last = row(order, grid).findLast(([t]) => serves(t))?.[1];
      return last === undefined || grid.isOver(last) ? undefined : last;
    };
    const servingFirst = [...platforms].sort((a, b) => Number(serves(b)) - Number(serves(a)));
    const order = beyond(platforms) === undefined ? platforms : servingFirst;
    const last = beyond(order);
    const wide = last === undefined ? grid : grid.widenedTo(last.right);
    for (const [{ id }, box] of row(order, wide)) this.#place(id, box);
    return wide;
  }

  #widthOf({ id, size }: TeamNode): number {
    return this.#widths.get(id) ?? size.width;
  }

  #place(id: string, box: Rect): void {
    this.#sheet.place(id, box);
    this.#kept.place(id, box);
  }

  /** the platforms and lanes below the row, each once what it stands under has its place: that may come after it in their order */
  #drawLower(): void {
    let isMore = true;
    while (isMore) {
      isMore = false;
      for (const row of this.#rows.lower) {
        if (this.#sheet.has(row.team.id) || !this.#sheet.has(row.over)) continue;
        this.#drawBelow(row);
        isMore = true;
      }
    }
  }

  #drawBelow({ team, over }: LowerRow): void {
    const { id, position, size } = team;
    const { x, bottom } = this.at(over);
    const width = this.#widthOf(team);
    if (!this.#isLane(id)) {
      const start = { x, y: LaneGrid.top(bottom, STACK_GAP), width, height: size.height };
      return this.#place(id, this.#sheet.free(id, start, "right", SIDE_GAP));
    }
    const apart = position.y - Box.of(this.#teams.get(over)!).bottom;
    const y = LaneGrid.top(bottom, this.#isLane(over) ? LaneGrid.gap(apart) : STACK_GAP);
    const lane = { x: this.#grid.x, y, width, height: size.height };
    const wide = { ...lane, width: Math.max(width, this.#grid.width) };
    // a higher platform beside the one over it may reach down to it
    this.#place(id, this.#sheet.covered(wide).length > 0 ? lane : wide);
  }

  #drawLane({ team, y, under }: PlannedLane): void {
    const { width, height } = team.size;
    const wide = Math.max(width, this.#grid.width);
    const isBelow = this.#sheet.has(team.id);
    const lane = {
      x: this.#grid.x,
      y,
      width: isBelow ? this.at(team.id).width : wide,
      height,
    };
    const starts = under.map((other) => ({
      id: other.id,
      start: this.#startUnder(other, y + height, Box.of(team).right),
    }));
    const over = LaneExtensions.over(lane, starts, this.#kept);
    for (const team of under) {
      const { id } = team;
      const box = this.#kept.at(id);
      this.#ends.set(id, box.right);
      this.#place(id, this.#isPlatform(id) ? { ...box, width: this.#widthOf(team) } : box);
    }
    // each lane over a further platform ends as far out as it does
    const reached = this.#rows.extensions.reached(team.id).map(({ id }) => this.#ends.get(id)!);
    const box = { ...over, width: Box.hundredths(Math.max(over.right, ...reached) - over.x) };
    this.#place(team.id, box);
    for (const id of this.#ties.of(team.id, "right")) this.#keep(id);
  }

  /**
   * The first place under the extension of a lane that ends at `bottom`, and ended at `right`: for a
   * further platform without its end under teams of its own, for a team that runs on a platform down
   * to that
   */
  #startUnder({ id, type, position, size }: TeamNode, bottom: number, right: number): Box {
    const start = this.#grid.underExtension(size, bottom);
    const { minSize } = TEAM_TYPE_SPECS[type];
    if (type === "platform") {
      const over = this.#rows.teamsOver(id).map((team) => Box.of(team));
      const width = LaneGrid.ownWidth(Box.of({ position, size }), over, right);
      return new Box({ ...start, width });
    }
    const on = this.#ties.of(id, "below").find((other) => this.#sheet.has(other));
    if (on === undefined) return start;
    const height = Math.max(this.at(on).y - STACK_GAP - start.y, minSize.height);
    return new Box({ ...start, height });
  }

  /** the least that a team right of lanes needs, once all of those are drawn; one under the end of another lane has its place there */
  #keep(id: string): void {
    if (this.#ties.of(id, "above").some((other) => this.#isLane(other))) return;
    const rows = this.#ties.of(id, "left").filter((other) => this.#rows.isRow(other));
    if (!rows.every((row) => this.#kept.has(row))) return;
    const boxes = rows.map((row) => this.#kept.at(row));
    this.#kept.place(id, LaneGrid.lowestBeside(boxes, "right", this.#teams.get(id)!));
  }
}
