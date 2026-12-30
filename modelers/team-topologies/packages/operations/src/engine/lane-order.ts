/**
 * The order and the gaps a redraw stacks the lanes in: as they stand, but one no platform
 * serves goes above those one serves, 90 apart (lane-grid.ts), and so above the platforms,
 * however it stood to them. So a platform serves the same lanes before and after.
 */
import type { TeamNode } from "@miragon/team-topologies-schema-model";

import { LANE_GAP, type TeamArrangement } from "./arrangement.js";
import { Box } from "./box.js";
import { BREAK_GAP, LaneGrid } from "./lane-grid.js";
import type { ServedLanes } from "./served-lanes.js";

/** a lane, and the gap to the one above it; `isApart`: whether that one is the last that no platform serves */
export interface LaneRow {
  readonly team: TeamNode;
  readonly gap: number;
  readonly isApart: boolean;
}

export class LaneOrder {
  readonly #arrangement: TeamArrangement;
  readonly #served: ServedLanes;
  readonly #isOverPlatform: (lane: string) => boolean;

  /** `isOverPlatform`: whether a lane has an interaction with a platform below it, a service or another */
  constructor(
    arrangement: TeamArrangement,
    served: ServedLanes,
    isOverPlatform: (lane: string) => boolean,
  ) {
    this.#arrangement = arrangement;
    this.#served = served;
    this.#isOverPlatform = isOverPlatform;
  }

  /** the rows, top to bottom; the gap of the first is 0 */
  rows(lanes: readonly TeamNode[]): LaneRow[] {
    const standing = [...lanes].sort((a, b) => this.#arrangement.compare(a, b));
    const stoodUnder = new Map(standing.slice(1).map((lane, i) => [lane, standing[i]!]));
    const drawn = [...standing].sort((a, b) => Number(this.#isLow(a)) - Number(this.#isLow(b)));
    return drawn.map((team, i) => {
      const upper = drawn[i - 1];
      if (upper === undefined) return { team, gap: 0, isApart: false };
      const isApart = this.#served.isServed(team.id) && !this.#served.isServed(upper.id);
      if (isApart) return { team, gap: BREAK_GAP, isApart };
      const wereNeighbours = stoodUnder.get(team) === upper;
      const apart = wereNeighbours ? team.position.y - Box.of(upper).bottom : LANE_GAP;
      return { team, gap: LaneGrid.gap(apart), isApart };
    });
  }

  #isLow({ id }: TeamNode): boolean {
    return this.#served.isServed(id) || this.#isOverPlatform(id);
  }
}
