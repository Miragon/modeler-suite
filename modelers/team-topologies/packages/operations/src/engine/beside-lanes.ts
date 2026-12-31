/**
 * The teams beside the lanes a redraw draws, each on the side it stood on: next to the
 * lanes (or the platform) it has an interaction with (lane-grid.ts). It grows over all of
 * them, and gets lower only where it would else stand beside a lane it has no interaction
 * with, over another team, or closer to the next one on its side than two lanes are. A team
 * without such an interaction stays level with the lane it stood nearest to.
 */
import type { Rect } from "@miragon/modeler-operations";
import type { TeamNode } from "@miragon/team-topologies-schema-model";

import { LANE_GAP, SIDE_GAP } from "./arrangement.js";
import { Box } from "./box.js";
import { BoxIndex } from "./box-index.js";
import { ById } from "./by-id.js";
import { LaneGrid } from "./lane-grid.js";
import type { Sheet } from "./sheet.js";
import type { Ties } from "./ties.js";

/** a team beside the lanes and platforms `at`, as they are drawn, and where it goes at its own height */
interface Seated {
  readonly team: TeamNode;
  readonly side: "left" | "right";
  readonly at: ReadonlyMap<string, Box>;
  readonly box: Box;
}

/** what the teams stand beside, on the sheet already */
export interface Rows {
  /** top to bottom */
  readonly lanes: readonly TeamNode[];
  readonly platforms: readonly TeamNode[];
}

export class BesideLanes {
  readonly #sheet: Sheet;
  readonly #ties: Ties;
  readonly #lanes: readonly TeamNode[];
  /** the lanes and platforms by id */
  readonly #rows: ReadonlySet<string>;
  /** where they stood */
  readonly #stood: Box;

  constructor(sheet: Sheet, ties: Ties, { lanes, platforms }: Rows) {
    this.#sheet = sheet;
    this.#ties = ties;
    this.#lanes = lanes;
    this.#rows = new Set([...lanes, ...platforms].map((t) => t.id));
    this.#stood = Box.around(lanes.map((t) => Box.of(t)))!;
  }

  /** draws `teams` on the sheet, those with an interaction first, on each side the nearest first */
  draw(teams: readonly TeamNode[]): void {
    const ordered = [...teams].sort((a, b) => this.#compare(a, b));
    const seated = new Map(ordered.flatMap((t) => this.#seated(t) ?? []).map((s) => [s.team, s]));
    const places = new BoxIndex<Seated>();
    for (const s of seated.values()) places.add(s.box, s);
    for (const s of seated.values()) {
      const { team, side, at } = s;
      const box = this.#isAmiss(s, places)
        ? LaneGrid.lowestBeside([...at.values()], side, team)
        : s.box;
      this.#sheet.place(team.id, this.#sheet.free(team.id, box, side, SIDE_GAP));
    }
    for (const team of ordered) if (!seated.has(team)) this.#drawLoose(team);
  }

  #compare(a: TeamNode, b: TeamNode): number {
    const away = (t: TeamNode): number =>
      Math.max(this.#stood.x - Box.of(t).right, t.position.x - this.#stood.right);
    return away(a) - away(b) || a.position.y - b.position.y || ById.compare(a, b);
  }

  #seated(team: TeamNode): Seated | undefined {
    const [rightOf, leftOf] = [this.#drawn(team, "left"), this.#drawn(team, "right")];
    const [side, at] =
      rightOf.size > 0 ? (["right", rightOf] as const) : (["left", leftOf] as const);
    if (at.size === 0) return undefined;
    return { team, side, at, box: LaneGrid.beside([...at.values()], side, team.size) };
  }

  /** the lanes and platforms on one side of `team` that it has an interaction with */
  #drawn({ id }: TeamNode, side: "left" | "right"): Map<string, Box> {
    const others = this.#ties.of(id, side).filter((other) => this.#sheet.has(other));
    return new Map(others.map((other) => [other, this.#sheet.at(other)]));
  }

  /** whether the team at its own height would stand beside a lane or platform it has no interaction with, over a team, or crowd another */
  #isAmiss(seated: Seated, places: BoxIndex<Seated>): boolean {
    const { at, box } = seated;
    if (this.#sheet.covered(box).length > 0) return true;
    const { x, width } = Box.around(at.values())!;
    const level: Rect = { ...box, x, width };
    if (this.#sheet.covered(level).some((id) => this.#rows.has(id) && !at.has(id))) return true;
    const near = { ...box, y: box.y - LANE_GAP, height: box.height + 2 * LANE_GAP };
    return places.all(near).some((hit) => hit.value !== seated);
  }

  /** a team without an interaction with one of them: level with the lane it stood nearest to, on the side of it that it stood on */
  #drawLoose(team: TeamNode): void {
    const was = Box.of(team);
    const twiceMiddle = (box: Box): number => box.y + box.bottom;
    const away = (lane: TeamNode): number =>
      Math.abs(Box.hundredths(twiceMiddle(Box.of(lane)) - twiceMiddle(was)));
    const nearest = this.#lanes.reduce((best, lane) => (away(lane) < away(best) ? lane : best));
    const [stood, lane] = [Box.of(nearest), this.#sheet.at(nearest.id)];
    const isLevel = was.y < stood.bottom && stood.y < was.bottom;
    const side = BesideLanes.#sideOf(team, stood);
    const beside = LaneGrid.beside([lane], side, team.size);
    const start = isLevel
      ? { ...beside.position, y: Math.round(lane.y + was.y - stood.y) }
      : beside.position;
    const box = this.#sheet.free(team.id, { ...team.size, ...start }, side, SIDE_GAP);
    this.#sheet.place(team.id, box);
  }

  /** the side of a lane that the middle of a team lies past; for one over or under the lane its type's */
  static #sideOf(team: TeamNode, lane: Box): "left" | "right" {
    const twiceMiddle = team.position.x + Box.of(team).right;
    if (Box.hundredths(twiceMiddle - 2 * lane.x) < 0) return "left";
    const isOver = Box.hundredths(twiceMiddle - 2 * lane.right) < 0;
    return isOver && team.type === "enabling" ? "left" : "right";
  }
}
