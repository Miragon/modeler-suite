/**
 * The teams that serve one lane alone from below, a complicated-subsystem team as a service
 * for one: they stand under an extension of that lane, past the end of the others
 * (lane-grid.ts). A platform serves a stack, so it is none of them.
 */
import type { Rect } from "@miragon/modeler-operations";
import type { TeamNode } from "@miragon/team-topologies-schema-model";

import { SIDE_GAP } from "./arrangement.js";
import { Box } from "./box.js";
import { ById } from "./by-id.js";
import { LaneGrid } from "./lane-grid.js";
import type { Sheet } from "./sheet.js";
import type { Ties } from "./ties.js";

/** a team to draw under an extension, and the first place it may have there */
interface Under {
  readonly id: string;
  readonly start: Rect;
}

export class LaneExtensions {
  readonly #teams: ReadonlyMap<string, TeamNode>;
  readonly #ties: Ties;

  /** `teams`: where they stand, of a topology or a batch's scene */
  constructor(teams: readonly TeamNode[], ties: Ties) {
    this.#teams = new Map(teams.map((t) => [t.id, t]));
    this.#ties = ties;
  }

  /** the teams under the extension of a lane, or that belong there, left to right */
  under(lane: string): TeamNode[] {
    return this.#ties
      .of(lane, "below")
      .map((id) => this.#teams.get(id)!)
      .filter((t) => t.type !== "platform" && t.type !== "stream-aligned")
      .sort(LaneExtensions.fromTheLeft);
  }

  /** the grid the lanes stand on, or would */
  grid(lanes: readonly TeamNode[]): LaneGrid {
    return LaneGrid.of(
      lanes.map((lane) => {
        const [first] = this.under(lane.id);
        return { box: Box.of(lane), under: first && Box.of(first) };
      }),
    );
  }

  /** draws the teams under the extension of a lane, each in the first free slot; the lane's box, as far as over the last of them */
  static over(lane: Rect, under: readonly Under[], sheet: Pick<Sheet, "free" | "place">): Box {
    let { right } = new Box(lane);
    for (const { id, start } of under) {
      const box = sheet.free(id, start, "right", SIDE_GAP);
      sheet.place(id, box);
      right = Math.max(right, box.right);
    }
    return new Box({ ...lane, width: Box.hundredths(right - lane.x) });
  }

  /** the order the teams in one row below the lanes stand in */
  static fromTheLeft(a: TeamNode, b: TeamNode): number {
    return a.position.x - b.position.x || a.position.y - b.position.y || ById.compare(a, b);
  }
}
