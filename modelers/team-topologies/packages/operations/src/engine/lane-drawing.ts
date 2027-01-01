/**
 * The teams of a redraw in lanes (lane-plan.ts), each drawn where it goes, with a line for what
 * it moved and what it resized: the lanes from the top, then the platforms, the teams under the
 * lanes, and the others by their ids.
 *
 * It resizes a team only where the grid needs it: the lanes grow to the widest of them, further
 * over what stands under their ends or where a platform that serves one would not reach under
 * them, the only platform to the lanes' width, and any to under the last of the teams over its
 * end. None of them gets narrower. The heights of the others: beside-lanes.ts, and lane-plan.ts
 * for one between a lane and a platform.
 */
import { cut, idList } from "@miragon/modeler-operations";
import type { TeamNode, TtDocument } from "@miragon/team-topologies-schema-model";

import { TeamArrangement } from "./arrangement.js";
import { Box } from "./box.js";
import { ById } from "./by-id.js";
import type { PairEnds } from "./ends.js";
import { LaneOrder } from "./lane-order.js";
import { LanePlan } from "./lane-plan.js";
import { FEW } from "./named.js";
import { RedrawnRows } from "./redrawn-rows.js";
import type { ServedLanes } from "./served-lanes.js";
import type { Sheet } from "./sheet.js";
import { Ties } from "./ties.js";

export class LaneDrawing {
  readonly #teams: readonly TeamNode[];
  readonly #ties: Ties;
  readonly #rows: RedrawnRows;
  readonly #plan: LanePlan;

  /** `before`, `served`: what the interactions of `doc` connect, and the lanes its platforms serve, which the drawing keeps */
  constructor({ nodes, flows }: TtDocument, before: PairEnds, served: ServedLanes) {
    this.#teams = nodes;
    this.#ties = new Ties(before);
    this.#rows = new RedrawnRows({ nodes, flows, ties: this.#ties, served });
    const order = new LaneOrder(TeamArrangement.of(nodes), this.#rows);
    const planned = { nodes, ties: this.#ties, rows: this.#rows, order };
    const plan = new LanePlan({ ...planned, widths: new Map() });
    // what stands beside a platform goes further out with the end of that
    const widths = plan.short;
    this.#plan = widths.size === 0 ? plan : new LanePlan({ ...planned, widths });
  }

  /** draws every team on `sheet`; the box around the lanes over the platforms, or around these where no lane is */
  draw(sheet: Sheet): Box {
    const { lanes } = this.#plan;
    const drawn = new Set<TeamNode>();
    const draw = (team: TeamNode, where: string): void => {
      drawn.add(team);
      this.#drawTeam(sheet, team, where);
    };
    for (const [k, { team, isApart }] of lanes.entries())
      draw(team, `as lane ${k + 1}${isApart ? ", a gap below the lanes no platform serves" : ""}`);
    const { platforms, lower, extensions } = this.#rows;
    const side = lanes.length > 0 ? "below" : "above";
    for (const team of platforms) draw(team, `${side} the stream-aligned teams`);
    const drawUnder = ({ id }: TeamNode): void => {
      for (const team of extensions.under(id)) draw(team, `below ${cut(id)}`);
    };
    for (const { team } of lanes) drawUnder(team);
    for (const { team, over } of lower) {
      draw(team, `below ${cut(over)}`);
      drawUnder(team);
    }
    const upper = lanes.length > 0 ? lanes.map(({ team }) => team) : platforms;
    const rows = upper.map(({ id }) => this.#plan.at(id));
    for (const team of new ById(this.#teams.filter((other) => !drawn.has(other))))
      draw(team, `${this.#sideOf(this.#plan.at(team.id), rows)} the stream-aligned teams`);
    return Box.around(rows)!;
  }

  /** where a team stands to the lanes: over or below them too, where it works with none of these */
  #sideOf(team: Box, rows: readonly Box[]): string {
    const { x, bottom } = Box.around(rows)!;
    if (team.right <= x) return "left of";
    if (rows.some(({ right }) => right <= team.x)) return "right of";
    return team.y >= bottom ? "below" : "above";
  }

  #drawTeam(sheet: Sheet, team: TeamNode, where: string): void {
    const { id, size } = team;
    const box = this.#plan.at(id);
    sheet.draw(id, box, where);
    if (box.width !== size.width) sheet.say(`widened ${cut(id)} ${this.#whyWider(team, box)}`);
    if (box.height === size.height) return;
    const isIdle = this.#ties.all(id).length === 0;
    const to = isIdle ? "its own height, as it works with no team" : "the teams it works with";
    sheet.say(`resized ${cut(id)} to ${to}`);
  }

  #whyWider({ id }: TeamNode, { right }: Box): string {
    const under = this.#rows.extensions.reached(id).map((team) => team.id);
    if (under.length > 0) return `over ${idList(under, FEW, "and")}`;
    const over = this.#rows.teamsOver(id).map((team) => team.id);
    const isLast = over.some((team) => this.#plan.at(team).right === right);
    return isLast ? `under ${idList(over, FEW, "and")}` : "to the lanes' width";
  }
}
