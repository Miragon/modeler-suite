/**
 * The teams of a redraw in lanes, on the drawing guide's grid (lane-grid.ts): the
 * stream-aligned teams in their order (lane-order.ts), a team that serves one of them from
 * below, but a platform, under an extension of that lane (lane-extensions.ts), the platforms
 * below them all, and the other teams beside those they have an interaction with
 * (beside-lanes.ts), for which a team under an extension leaves room.
 *
 * It resizes a team only where the grid needs it: the lanes grow to the widest of them,
 * further where a platform that serves one would not reach under them, and the only platform
 * to the lanes' width. None of them gets narrower. The heights of the others: beside-lanes.ts.
 */
import { cut, idList } from "@miragon/modeler-operations";
import type { TeamNode, TeamType, TtDocument } from "@miragon/team-topologies-schema-model";

import { TeamArrangement } from "./arrangement.js";
import { BesideLanes } from "./beside-lanes.js";
import { Box } from "./box.js";
import { ById } from "./by-id.js";
import type { PairEnds } from "./ends.js";
import { LaneExtensions } from "./lane-extensions.js";
import { LaneGrid } from "./lane-grid.js";
import { LaneOrder } from "./lane-order.js";
import { FEW } from "./named.js";
import type { ServedLanes } from "./served-lanes.js";
import { Sheet } from "./sheet.js";
import { Ties } from "./ties.js";

/** a lane, its top, and the teams under its extension, left to right */
interface Lane {
  readonly team: TeamNode;
  readonly y: number;
  readonly isApart: boolean;
  readonly under: readonly TeamNode[];
}

export class LaneDrawing {
  readonly #teams: ReadonlyMap<string, TeamNode>;
  readonly #ties: Ties;
  readonly #extensions: LaneExtensions;
  readonly #arrangement: TeamArrangement;
  readonly #served: ServedLanes;
  /** where the teams go while they are worked out: in another order than the report names them in */
  readonly #plan: Sheet;

  /** `served`: the lanes the platforms of `doc` serve, which the drawing keeps */
  constructor(
    { nodes }: TtDocument,
    before: PairEnds,
    arrangement: TeamArrangement,
    served: ServedLanes,
  ) {
    this.#teams = new Map(nodes.map((t) => [t.id, t]));
    this.#ties = new Ties(before);
    this.#extensions = new LaneExtensions(nodes, this.#ties);
    this.#arrangement = arrangement;
    this.#served = served;
    this.#plan = new Sheet(new Map(nodes.map((t) => [t.id, Box.of(t)])));
  }

  /** draws every team on `sheet`; the box around the lanes */
  draw(sheet: Sheet): Box {
    const lanes = this.#lanes();
    const lowest = lanes.at(-1)!;
    const platforms = this.#ofType("platform");
    const grid = this.#drawPlatforms(
      platforms,
      this.#extensions.grid(lanes.map(({ team }) => team)),
      lowest.y + lowest.team.size.height,
    );
    const kept = new Sheet(new Map());
    for (const { id } of platforms) kept.place(id, this.#plan.at(id));
    // from the lowest: a longer lane below keeps what goes under the ones above it off its end
    for (const lane of [...lanes].reverse()) this.#drawLane(lane, grid, kept);
    const under = lanes.flatMap((lane) => lane.under);
    const isDrawn = new Set([...lanes.map(({ team }) => team), ...platforms, ...under]);
    const beside = [...this.#teams.values()].filter((t) => !isDrawn.has(t));
    const heightOf = ({ id, type, size }: TeamNode): number =>
      this.#ties.all(id).length > 0 ? size.height : LaneGrid.idleHeight(type, size.height);
    const rows = { lanes: lanes.map(({ team }) => team), platforms };
    new BesideLanes(this.#plan, this.#ties, rows).draw(
      beside.map((t) => ({ ...t, size: { ...t.size, height: heightOf(t) } })),
    );
    this.#report(sheet, lanes, [...platforms, ...under, ...new ById(beside)]);
    return Box.around(lanes.map(({ team }) => this.#plan.at(team.id)))!;
  }

  #lanes(): Lane[] {
    const isOverPlatform = (lane: string): boolean =>
      this.#ties.of(lane, "below").some((id) => this.#teams.get(id)!.type === "platform");
    const order = new LaneOrder(this.#arrangement, this.#served, isOverPlatform);
    const streams = this.#ofType("stream-aligned");
    let y = Math.min(...streams.map((t) => t.position.y));
    return order.rows(streams).map(({ team, gap, isApart }) => {
      const top = LaneGrid.top(y, gap);
      y = top + team.size.height;
      return { team, y: top, isApart, under: this.#extensions.under(team.id) };
    });
  }

  /**
   * The platforms as they stand, from the left; where one that serves a lane would not
   * reach under them, those that do go first. The grid of the lanes, wider where one still
   * would not.
   */
  #drawPlatforms(platforms: readonly TeamNode[], grid: LaneGrid, bottom: number): LaneGrid {
    const serves = ({ id }: TeamNode): boolean =>
      this.#ties.of(id, "above").some((t) => this.#teams.get(t)!.type === "stream-aligned");
    const row = (order: readonly TeamNode[], on: LaneGrid): [TeamNode, Box][] => {
      const boxes = on.platformRow(
        order.map((t) => t.size),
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
    for (const [{ id }, box] of row(order, wide)) this.#plan.place(id, box);
    return wide;
  }

  /** `kept`: what no team under an extension stands on */
  #drawLane({ team, y, under }: Lane, grid: LaneGrid, kept: Sheet): void {
    const { width, height } = team.size;
    const lane = { x: grid.x, y, width: Math.max(width, grid.width), height };
    const starts = under.map(({ id, size }) => ({
      id,
      start: grid.underExtension(size, y + height),
    }));
    kept.place(team.id, LaneExtensions.over(lane, starts, kept));
    for (const { id } of [team, ...under]) this.#plan.place(id, kept.at(id));
    for (const id of this.#ties.of(team.id, "right")) this.#keep(id, kept);
  }

  /** the least that a team right of lanes needs, once all of those are drawn */
  #keep(id: string, kept: Sheet): void {
    const isRow = (other: string): boolean => TeamArrangement.isRow(this.#teams.get(other)!.type);
    const rows = this.#ties.of(id, "left").filter(isRow);
    if (!rows.every((row) => kept.has(row))) return;
    const boxes = rows.map((row) => kept.at(row));
    kept.place(id, LaneGrid.lowestBeside(boxes, "right", this.#teams.get(id)!));
  }

  #report(sheet: Sheet, lanes: readonly Lane[], others: readonly TeamNode[]): void {
    for (const [k, { team, isApart, under }] of lanes.entries()) {
      const box = this.#plan.at(team.id);
      const apart = isApart ? ", a gap below the lanes no platform serves" : "";
      sheet.draw(team.id, box, `as lane ${k + 1}${apart}`);
      if (box.width === team.size.width) continue;
      const over = under.map((t) => t.id);
      const why = over.length > 0 ? `over ${idList(over, FEW, "and")}` : "to the lanes' width";
      sheet.say(`widened ${cut(team.id)} ${why}`);
    }
    const left = this.#plan.at(lanes[0]!.team.id).x;
    const over = new Map(lanes.flatMap(({ team, under }) => under.map((t) => [t, team.id])));
    for (const team of others) {
      const box = this.#plan.at(team.id);
      const lane = over.get(team);
      const side = box.right <= left ? "left" : "right";
      const isPlatform = team.type === "platform";
      const at = isPlatform ? "below" : `${side} of`;
      sheet.draw(
        team.id,
        box,
        lane === undefined ? `${at} the stream-aligned teams` : `below ${cut(lane)}`,
      );
      if (box.width !== team.size.width) sheet.say(`widened ${cut(team.id)} to the lanes' width`);
      const isIdle = this.#ties.all(team.id).length === 0;
      const to = isIdle ? "its own height, as it works with no team" : "the teams it works with";
      if (box.height !== team.size.height) sheet.say(`resized ${cut(team.id)} to ${to}`);
    }
  }

  #ofType(type: TeamType): TeamNode[] {
    return [...this.#teams.values()]
      .filter((t) => t.type === type)
      .sort(LaneExtensions.fromTheLeft);
  }
}
