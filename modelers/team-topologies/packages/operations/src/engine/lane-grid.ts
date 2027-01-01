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
  type InteractionMode,
  TEAM_TYPE_SPECS,
  type TeamType,
} from "@miragon/team-topologies-schema-model";
import { MAX_LANE_GAP } from "@miragon/team-topologies-schema-model/interactions";
import type { Rect, Size } from "@miragon/modeler-operations";

import { LANE_GAP, SIDE_GAP, STACK_GAP, TOUCH } from "./arrangement.js";
import { Box } from "./box.js";

/** the gap over the lanes a platform serves, below the ones it does not */
export const BREAK_GAP = 90;
/** the first lane of a diagram, and how high a platform under it is */
export const FIRST_LANE: Rect = { x: 220, y: 150, width: 600, height: 96 };
export const PLATFORM_HEIGHT = 110;
/** the gap between one stack with its platform and the next */
export const GROUP_GAP = 120;
/** what a team between the lowest lane and the platform takes: the gap over it, and its height at least */
export const BETWEEN = STACK_GAP + TEAM_TYPE_SPECS["complicated-subsystem"].minSize.height;
/** how much of a platform lies under the lanes at least: half as wide as the triangle that stands there */
const SEAT_WIDTH = INTERACTION_MODE_SPECS["x-as-a-service"].defaultSize.width / 2;
/** how high the triangle of a platform is, unless it has to reach further */
export const TRIANGLE_HEIGHT = INTERACTION_MODE_SPECS["x-as-a-service"].defaultSize.height;
/** how far an interaction between two rows reaches into both: as far as a platform's triangle does */
export const INTO_LANES = TRIANGLE_HEIGHT - STACK_GAP;
/** how far a flow of change stays from a team beside the lanes that reaches higher than the first of them */
const FLOW_CLEARANCE = 24;

/** where a team beside the lanes stands */
export type LaneSide = "left" | "right";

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
      const width = Box.hundredths(under!.x - SIDE_GAP - x);
      // a team that stands further left is not under an extension yet
      return width >= TEAM_TYPE_SPECS["stream-aligned"].minSize.width ? width : box.width;
    });
    return new LaneGrid(x, Math.min(...upToTeam));
  }

  get right(): number {
    return Box.hundredths(this.x + this.width);
  }

  /** the guide's gap for two lanes that stand `apart` */
  static gap(apart: number): number {
    const gap = Box.hundredths(apart);
    if (gap > MAX_LANE_GAP) return BREAK_GAP;
    return gap < (LANE_GAP + MAX_LANE_GAP) / 2 ? LANE_GAP : MAX_LANE_GAP;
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

  /**
   * The width of a platform without its end under teams that run on it. That starts a gap before the
   * first of them, or where its lanes ended, at `right`: another team may stand in between. The whole
   * one where that leaves no platform
   */
  static ownWidth(platform: Box, over: readonly Rect[], right: number): number {
    if (over.length === 0) return platform.width;
    const least = TEAM_TYPE_SPECS.platform.minSize.width;
    const first = Math.min(platform.right, ...over.map(({ x }) => x - SIDE_GAP));
    const width = Box.hundredths(Math.min(first, Math.max(right, platform.x + least)) - platform.x);
    return width < least ? platform.width : width;
  }

  /** whether enough of a platform lies under the lanes for its triangle */
  isOver(platform: Box): boolean {
    return Box.hundredths(this.right - platform.x) >= SEAT_WIDTH;
  }

  /** the grid with lanes that end at `right`, where they end before */
  widenedTo(right: number): LaneGrid {
    return new LaneGrid(this.x, Math.max(this.width, this.widthTo(right)));
  }

  /** the grid with lanes that end at `right`, where that is known */
  endingAt(right: number | undefined): LaneGrid {
    return right === undefined ? this : new LaneGrid(this.x, this.widthTo(right));
  }

  /** how wide a lane is that ends at `right` */
  widthTo(right: number): number {
    return Box.hundredths(right - this.x);
  }

  /** the first place for a team under the extension of a lane that ends at `bottom`; down, so that `of` reads no larger width off it */
  underExtension(size: Size, bottom: number): Box {
    const y = LaneGrid.top(bottom, STACK_GAP);
    return new Box({ x: Math.floor(this.right + SIDE_GAP), y, ...size });
  }

  /** a team of `size` beside the ones it works with: centred on one, over the whole of several */
  static beside(teams: readonly Rect[], side: LaneSide, size: Size): Box {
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
    side: LaneSide,
    { type, size: { width, height } }: { readonly type: TeamType; readonly size: Size },
  ): Box {
    const least = Math.min(height, TEAM_TYPE_SPECS[type].minSize.height);
    return LaneGrid.beside(teams, side, { width, height: least });
  }

  /** the height of a team that works with one lane: its own, but no more than the guide's */
  static ownHeight(type: TeamType, height: number): number {
    const { minSize, defaultSize } = TEAM_TYPE_SPECS[type];
    return Math.min(height, type === "enabling" ? minSize.height : defaultSize.height);
  }

  /** the height of a team that works with nobody: its own, but for one that grew over several lanes */
  static idleHeight(type: TeamType, height: number): number {
    const isGrown = height > TEAM_TYPE_SPECS[type].defaultSize.height + TOUCH;
    return isGrown ? LaneGrid.ownHeight(type, height) : height;
  }

  /** how high an interaction over a gap is: as the gap needs, and no lower than its mode makes it */
  static heightOver(gap: number, mode: InteractionMode): number {
    return Math.max(INTERACTION_MODE_SPECS[mode].defaultSize.height, LaneGrid.#across(gap));
  }

  /** whether an interaction was made as high as a gap needed */
  static isStretched(height: number, gap: number): boolean {
    return height === LaneGrid.#across(gap);
  }

  static #across(gap: number): number {
    return Math.ceil(gap) + INTO_LANES;
  }

  /** the lowest y the flows of change may stand STACK_GAP above: the first lane's, or a little over a team that reaches higher */
  static topUnderFlows(lanes: Rect, teams: Rect): number {
    return Math.min(lanes.y, teams.y - FLOW_CLEARANCE + STACK_GAP);
  }
}
