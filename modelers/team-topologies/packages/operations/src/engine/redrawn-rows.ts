/**
 * What a drawing in lanes has over, in and below its row of platforms, which a redraw keeps
 * (lane-plan.ts). Over the row are the lanes. In it are the platforms that serve one of these or
 * work with one, but for the further ones, each under an extension of its own lanes
 * (lane-extensions.ts). Those that work with no lane are in it too, or below it where they stood
 * under another one. So is a lane that works with the platform over it, with all that stands
 * under that lane.
 */
import type { FlowShape, TeamNode } from "@miragon/team-topologies-schema-model";

import { DrawnStacks } from "./drawn-stacks.js";
import { LaneExtensions } from "./lane-extensions.js";
import type { ServedLanes } from "./served-lanes.js";
import type { Ties } from "./ties.js";

/** a platform or a lane below the row, and what it stands under */
export interface LowerRow {
  readonly team: TeamNode;
  readonly over: string;
}

/** the teams of a topology, what each works with, and whom the platforms serve */
export interface RedrawnTeams {
  readonly nodes: readonly TeamNode[];
  readonly flows: readonly FlowShape[];
  readonly ties: Ties;
  readonly served: ServedLanes;
}

export class RedrawnRows {
  readonly #ties: Ties;
  readonly #teams: ReadonlyMap<string, TeamNode>;
  readonly #drawn: DrawnStacks;
  /** the lanes that a platform of the row serves, and those that work with one from above */
  readonly #low = new Set<string>();
  readonly #isServed = new Set<string>();
  /** what each of those below the row stands under */
  readonly #over: ReadonlyMap<string, string>;
  readonly extensions: LaneExtensions;
  /** the lanes over the row, and the platforms in it, from the left */
  readonly lanes: readonly TeamNode[];
  readonly platforms: readonly TeamNode[];
  /** the platforms and lanes below it, in the order of their places */
  readonly lower: readonly LowerRow[];

  constructor({ nodes, flows, ties, served }: RedrawnTeams) {
    this.#ties = ties;
    this.#teams = new Map(nodes.map((team) => [team.id, team]));
    // a redraw closes any gap
    this.#drawn = new DrawnStacks({ teams: nodes, flows, notes: [] }, served, ties, Infinity);
    // the only platform is under all lanes, wherever it stands
    const hasFurther = this.#ofType("platform").length > 1;
    const stacks = hasFurther ? { drawn: this.#drawn, served } : undefined;
    this.extensions = new LaneExtensions(nodes, ties, stacks);
    const lanes = this.#ofType("stream-aligned");
    const lower = lanes.flatMap((lane) => this.#lanesBelow(lane));
    const below = new Set(lower.map(({ team }) => team));
    this.lanes = lanes.filter((lane) => !below.has(lane));
    this.lower = this.#withPlatforms(lower);
    this.#over = new Map(this.lower.map(({ team, over }) => [team.id, over]));
    const isInRow = ({ id }: TeamNode): boolean =>
      !this.extensions.further.has(id) && !this.#over.has(id);
    this.platforms = this.#ofType("platform").filter(isInRow);
    for (const { id } of this.platforms) {
      for (const lane of served.lanesOf(id)) this.#isServed.add(lane);
      for (const lane of ties.of(id, "above")) this.#low.add(lane);
    }
  }

  /** whether a platform of the row serves a lane */
  isServed(lane: string): boolean {
    return this.#isServed.has(lane);
  }

  /** whether a lane works with a platform of the row below it, by a service or otherwise */
  isOverPlatform(lane: string): boolean {
    return this.#low.has(lane);
  }

  /** a lane that works with the platform over it, and those stacked under that */
  #lanesBelow(lane: TeamNode): LowerRow[] {
    const over = this.#ties.of(lane.id, "above").find((id) => this.#isA(id, "platform"));
    if (over === undefined) return [];
    const { lanes } = this.#drawn.of(lane.id);
    const row = lanes.slice(lanes.indexOf(lane.id));
    return row.map((id, i) => ({ team: this.#teams.get(id)!, over: row[i - 1] ?? over }));
  }

  /**
   * The lanes below the row, and the platforms that stand under another platform or one of those
   * lanes, but for one that reaches from under a lane of the row to below the next platform of it
   */
  #withPlatforms(lanes: readonly LowerRow[]): LowerRow[] {
    const isOver = new Set(this.lanes.map(({ id }) => id));
    const platforms = this.#ofType("platform").flatMap((team) => {
      const over = this.#drawn.nearest(team.id, "above");
      const isInRow =
        over === undefined ||
        !this.#drawn.isRow(over) ||
        [over, ...this.#ties.of(team.id, "above")].some((id) => isOver.has(id));
      return isInRow ? [] : [{ team, over }];
    });
    // top to bottom, but one that no lane stands under goes where these leave room
    const withLane = new Set(lanes.map(({ over }) => over));
    const isLast = ({ team }: LowerRow): number =>
      Number(team.type === "platform" && !withLane.has(team.id));
    return [...lanes, ...platforms].sort(
      (a, b) => isLast(a) - isLast(b) || a.team.position.y - b.team.position.y,
    );
  }

  /** whether a team is a lane or a platform */
  isRow(id: string): boolean {
    return this.#drawn.isRow(id);
  }

  /** what a platform stands under that is not in the row, or one of its own lanes for a further one */
  rowOver(platform: string): string | undefined {
    return this.#over.get(platform) ?? this.extensions.further.get(platform)?.at(-1);
  }

  /** the teams that stand over a platform and are no lanes */
  teamsOver(platform: string): TeamNode[] {
    const over = this.#ties.of(platform, "above").filter((id) => !this.isRow(id));
    return over.map((id) => this.#teams.get(id)!);
  }

  #ofType(type: TeamNode["type"]): TeamNode[] {
    return [...this.#teams.values()]
      .filter((team) => team.type === type)
      .sort(LaneExtensions.fromTheLeft);
  }

  #isA(id: string, type: TeamNode["type"]): boolean {
    return this.#teams.get(id)!.type === type;
  }
}
