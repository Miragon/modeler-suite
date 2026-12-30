/**
 * The grid that lanes stand on, in the numbers of the drawing guide (the tt-format skill's
 * references/layout.md): one left edge and one width for all of them, 30 between two, 60
 * between two areas of one stack, the widest gap it goes on over (MAX_LANE_GAP), and 90
 * where another stack starts. The platforms stand in a row 54 below the lowest, and a team
 * beside the lanes 60 away, as high as those it works with. A team that serves one lane
 * alone from below stands under an extension of that lane, past the end of the others: a
 * lane of 600 is 830 wide over a team of 170.
 */
import {
  INTERACTION_MODE_SPECS,
  TEAM_TYPE_SPECS,
  type TeamType,
} from "@miragon/team-topologies-schema-model";
import { MAX_LANE_GAP } from "@miragon/team-topologies-schema-model/interactions";
import type { Rect, Size } from "@miragon/modeler-operations";

import { LANE_GAP, SIDE_GAP, STACK_GAP } from "./arrangement.js";
import { Box } from "./box.js";

/** the gap over the lanes a platform serves, below the ones it does not */
export const BREAK_GAP = 90;
/** how much of a platform lies under the lanes at least: half as wide as the triangle that stands there */
const SEAT_WIDTH = INTERACTION_MODE_SPECS["x-as-a-service"].defaultSize.width / 2;
/** how far a flow of change stays from a team beside the lanes that reaches higher than the first of them */
const FLOW_CLEARANCE = 24;

/** a lane where it stands, and the first of the teams under its extension, if it has one */
export interface ExtensibleLane {
  readonly box: Box;
  readonly under: Box | undefined;
}

export class LaneGrid {
  readonly x: number;
  /** the width that the lanes share, one with an extension without that */
  readonly width: number;

  constructor(x: number, width: number) {
    this.x = x;
    this.width = width;
  }

  /**
   * The grid for lanes that stand somewhere: from the leftmost, as wide as the widest without
   * an extension. Where each has one, the narrowest of them up to the team under it.
   */
  static of(lanes: readonly ExtensibleLane[]): LaneGrid {
    const x = Math.round(Math.min(...lanes.map(({ box }) => box.x)));
    const plain = lanes.filter(({ under }) => under === undefined).map(({ box }) => box.width);
    if (plain.length > 0) return new LaneGrid(x, Math.max(...plain));
    const upToTeam = lanes.map(({ box, under }) => {
      const width = under!.x - SIDE_GAP - x;
      // a team that stands further left is not under an extension yet
      return width >= TEAM_TYPE_SPECS["stream-aligned"].minSize.width ? width : box.width;
    });
    return new LaneGrid(x, Math.min(...upToTeam));
  }

  get right(): number {
    return this.x + this.width;
  }

  /** the guide's gap for two lanes that stand `apart` */
  static gap(apart: number): number {
    if (LaneGrid.#written(apart) > MAX_LANE_GAP) return BREAK_GAP;
    return apart < (LANE_GAP + MAX_LANE_GAP) / 2 ? LANE_GAP : MAX_LANE_GAP;
  }

  /**
   * The top of what stands `gap` below a lane that ends at `bottom`, in whole units, down:
   * rounded up, a lane could stand further than MAX_LANE_GAP and leave the stack.
   */
  static top(bottom: number, gap: number): number {
    return Math.floor(bottom + gap);
  }

  /**
   * The platforms in a row below lanes that end at `bottom`; the only one is as wide as the
   * lanes at least, but for the half unit that a width read off a team may be over (`of`).
   */
  platformRow(sizes: readonly Size[], bottom: number): Box[] {
    let { x } = this;
    return sizes.map(({ width, height }) => {
      const isWidened = sizes.length === 1 && this.width - width > 0.5;
      const wide = isWidened ? this.width : width;
      const box = new Box({ x, y: LaneGrid.top(bottom, STACK_GAP), width: wide, height });
      x = Math.round(box.right + SIDE_GAP);
      return box;
    });
  }

  /** whether enough of a platform lies under the lanes for its triangle */
  isOver(platform: Box): boolean {
    return this.right - platform.x >= SEAT_WIDTH;
  }

  /** the grid with lanes that end at `right`, where they end before */
  widenedTo(right: number): LaneGrid {
    return new LaneGrid(this.x, Math.max(this.width, this.widthTo(right)));
  }

  /** how wide a lane is that ends at `right` */
  widthTo(right: number): number {
    return LaneGrid.#written(right - this.x);
  }

  /** the first place for a team under the extension of a lane that ends at `bottom`; down, so that `of` reads no larger width off it */
  underExtension(size: Size, bottom: number): Box {
    const y = LaneGrid.top(bottom, STACK_GAP);
    return new Box({ x: Math.floor(this.right + SIDE_GAP), y, ...size });
  }

  /** a team of `size` beside the ones it works with: centred on one, over the whole of several */
  static beside(teams: readonly Rect[], side: "left" | "right", size: Size): Box {
    const around = Box.around(teams)!;
    const least = teams.length > 1 ? Math.ceil(around.height) : 0;
    const height = Math.max(size.height, least);
    const x = side === "left" ? around.x - SIDE_GAP - size.width : around.right + SIDE_GAP;
    const y = around.y + around.height / 2 - height / 2;
    return new Box({ x: Math.round(x), y: Math.round(y), width: size.width, height });
  }

  /** the same as low as a team of its type may be, over the whole of several still */
  static lowestBeside(
    teams: readonly Rect[],
    side: "left" | "right",
    { type, size: { width, height } }: { readonly type: TeamType; readonly size: Size },
  ): Box {
    const least = Math.min(height, TEAM_TYPE_SPECS[type].minSize.height);
    return LaneGrid.beside(teams, side, { width, height: least });
  }

  /** a difference in the hundredths the format writes: it may miss one in its last bit */
  static #written(difference: number): number {
    return Math.round(difference * 100) / 100;
  }

  /** the lowest y the flows of change may stand STACK_GAP above: the first lane's, or a little over a team that reaches higher */
  static topUnderFlows(lanes: Rect, teams: Rect): number {
    return Math.min(lanes.y, teams.y - FLOW_CLEARANCE + STACK_GAP);
  }
}
