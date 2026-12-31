/**
 * How far a flow of change goes: the arrow over the diagram, from the leftmost to the
 * rightmost edge of the teams (the drawing guide's grid, skills/tt-format/references/layout.md).
 * A new one takes that span; one that reached over the teams it was drawn over keeps
 * reaching over them (flow-spans.ts).
 */
import { FLOW_SPEC, TEAM_TYPE_SPECS } from "@miragon/team-topologies-schema-model";

import { Box } from "./box.js";
import type { TeamNode } from "./draft.js";
import type { Scene } from "./scene.js";

/** the height of a new flow, the drawing guide's: with STACK_GAP below it, it clears a team beside the first lane */
export const FLOW_HEIGHT = 56;

/**
 * How far inside the outermost edge an arrow may start or end and still reach over the
 * teams: half of the narrowest team there may be, so at most half of a team lies past its end.
 */
const SHORT = TEAM_TYPE_SPECS.enabling.minSize.width / 2;

/** the teams a flow reaches over, in a line's words */
export type Reach = "all teams" | "all stream-aligned teams";

/** where an arrow starts and ends across the canvas */
export interface FlowEnds {
  readonly x: number;
  readonly right: number;
}

/** from the leftmost to the rightmost edge of some teams, in whole units */
export class FlowSpan implements FlowEnds {
  readonly x: number;
  readonly right: number;
  /** the upper edge of the topmost team */
  readonly top: number;
  /** the box around the teams, as they stand */
  readonly #teams: Box;

  private constructor(teams: Box) {
    this.x = Math.round(teams.x);
    this.right = Math.round(teams.right);
    this.top = teams.y;
    this.#teams = teams;
  }

  /** the span over `teams`, undefined for none */
  static over(teams: readonly TeamNode[]): FlowSpan | undefined {
    const box = Box.around(teams.map((team) => Box.of(team)));
    return box && new FlowSpan(box);
  }

  /** whether `ids` are flows and nothing but the notes on them */
  static areFlows(ids: readonly string[], scene: Scene): boolean {
    return ids.every((id) => {
      const on = scene.annotation(id)?.attachedTo;
      return scene.kindOf(id) === "flow" || (on !== undefined && ids.includes(on));
    });
  }

  /** the width of a flow that takes the span, never below what the canvas lets one have */
  get width(): number {
    return Math.max(this.right - this.x, FLOW_SPEC.minSize.width);
  }

  isReachedBy(box: Box): boolean {
    const { x, right } = this.#teams;
    return Box.hundredths(box.x - x) <= SHORT && Box.hundredths(right - box.right) <= SHORT;
  }
}

/** the spans of the teams at one time, taken once for however many arrows */
export class TeamSpans {
  readonly #all: FlowSpan | undefined;
  readonly #streams: FlowSpan | undefined;

  constructor(teams: readonly TeamNode[]) {
    this.#all = FlowSpan.over(teams);
    this.#streams = FlowSpan.over(teams.filter((t) => t.type === "stream-aligned"));
  }

  /** the span over the teams of `reach`, undefined for none */
  of(reach: Reach): FlowSpan | undefined {
    return reach === "all teams" ? this.#all : this.#streams;
  }

  /**
   * What an arrow at `box` reaches over: all teams, which holds where there is none,
   * else all stream-aligned ones; undefined where it ends before.
   */
  reachOf(box: Box): Reach | undefined {
    if (this.#all === undefined || this.#all.isReachedBy(box)) return "all teams";
    return this.#streams?.isReachedBy(box) ? "all stream-aligned teams" : undefined;
  }
}
