/**
 * The teams at the sides of the lanes in a redraw, once these and the platforms have their places
 * (lane-plan.ts): beside those they work with (beside-lanes.ts), over the end of the platform they
 * run on, or beside the one team they work with, which takes them along. The others come last, as
 * they get out of the way.
 */
import type { TeamNode } from "@miragon/team-topologies-schema-model";

import { SIDE_GAP, STACK_GAP } from "./arrangement.js";
import { BesideLanes } from "./beside-lanes.js";
import { ById } from "./by-id.js";
import { LaneExtensions } from "./lane-extensions.js";
import { LaneGrid } from "./lane-grid.js";
import { type Mate, MateColumns } from "./mate-columns.js";
import type { RedrawnRows } from "./redrawn-rows.js";
import type { Sheet } from "./sheet.js";
import type { Direction } from "./sweep.js";
import type { Side, Ties } from "./ties.js";

const SIDES = ["left", "right", "above", "below"] as const;
/** where a team goes on to that finds its place on a side of another one taken */
const OUTWARD: Readonly<Record<Side, Direction>> = {
  left: "left",
  right: "right",
  above: "up",
  below: "down",
};

export class RedrawnSides {
  readonly #teams: ReadonlyMap<string, TeamNode>;
  readonly #ties: Ties;
  readonly #rows: RedrawnRows;

  constructor(nodes: readonly TeamNode[], ties: Ties, rows: RedrawnRows) {
    this.#teams = new Map([...new ById(nodes)].map((team) => [team.id, team]));
    this.#ties = ties;
    this.#rows = rows;
  }

  /** draws those that `sheet` does not have yet; `lowest`: the lane right over the row of platforms */
  draw(sheet: Sheet, lowest: string | undefined): void {
    const all = [...this.#teams.values()];
    const topOf = ({ id }: TeamNode): number => sheet.at(id).y;
    const lanes = all.filter(({ type }) => type === "stream-aligned");
    const platforms = all.filter(({ type }) => type === "platform");
    const rows = { lanes: lanes.sort((a, b) => topOf(a) - topOf(b)), platforms };
    const sides = new BesideLanes(sheet, this.#ties, rows);
    const others = all.filter(({ id }) => !sheet.has(id));
    sides.draw(others.filter(({ id }) => this.#isBeside(id)));
    for (const { id } of platforms) this.#drawOver(id, this.#rows.rowOver(id) ?? lowest, sheet);
    this.#drawMates(
      [...this.#teams.keys()].filter((id) => sheet.has(id)),
      sheet,
    );
    const left = others.filter(({ id }) => !sheet.has(id));
    const heightOf = ({ type, size }: TeamNode): number => LaneGrid.idleHeight(type, size.height);
    sides.draw(left.map((team) => ({ ...team, size: { ...team.size, height: heightOf(team) } })));
  }

  /** whether a team has a lane or a platform at its side */
  #isBeside(id: string): boolean {
    const beside = [...this.#ties.of(id, "left"), ...this.#ties.of(id, "right")];
    return beside.some((other) => this.#rows.isRow(other));
  }

  /** the teams over the end of a platform that stand nowhere else, right of the `row` above it, each with those that work with it before the next one takes their place */
  #drawOver(platform: string, row: string | undefined, sheet: Sheet): void {
    if (row === undefined) return;
    const teams = this.#rows.teamsOver(platform).filter(({ id }) => !sheet.has(id));
    for (const { id, type, size } of teams.sort(LaneExtensions.fromTheLeft)) {
      // one that stood under a lane may be as high as several, which would reach down to the platform
      const own = { ...size, height: LaneGrid.idleHeight(type, size.height) };
      const start = LaneGrid.beside([sheet.at(row)], "right", own);
      sheet.place(id, sheet.free(id, start, "right", SIDE_GAP));
      this.#drawMates([id], sheet);
    }
  }

  /** the teams that work with one of those `at` the lanes, or with one that does, and with no lane or platform */
  #drawMates(at: readonly string[], sheet: Sheet): void {
    const isMate = (id: string): boolean =>
      !sheet.has(id) && ![id, ...this.#ties.all(id)].some((other) => this.#rows.isRow(other));
    const near = (id: string): string[] => this.#ties.all(id).filter(isMate).sort();
    const { all } = new MateColumns(at, near);
    for (const [, columns] of all) for (const mate of columns.flat()) this.#drawMate(mate, sheet);
  }

  /** a team on the side of the one it works with that it stood on, as far along that as before */
  #drawMate({ id, by }: Mate, sheet: Sheet): void {
    const { size, position } = this.#teams.get(id)!;
    const [was, box] = [this.#teams.get(by)!.position, sheet.at(by)];
    const x = Math.round(box.x + position.x - was.x);
    const y = Math.round(box.y + position.y - was.y);
    const side = SIDES.find((each) => this.#ties.of(by, each).includes(id))!;
    // from the one it works with outward, up to the gap between the two
    const [start, gap] =
      side === "left" || side === "right"
        ? [{ x: box.x, y }, SIDE_GAP]
        : [{ x, y: box.y }, STACK_GAP];
    sheet.place(id, sheet.free(id, { ...size, ...start }, OUTWARD[side], gap));
  }
}
