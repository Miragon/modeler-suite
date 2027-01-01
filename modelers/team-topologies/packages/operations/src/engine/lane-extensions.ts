/**
 * The teams that serve a lane from below past the end of the others (lane-grid.ts), under an
 * extension of it: a complicated-subsystem team as a service for one lane alone, or a further
 * platform of a stack, which serves the lanes extended over it, from the lowest of them up. The
 * platform under all lanes of a stack is none of them.
 */
import type { Rect } from "@miragon/modeler-operations";
import type { TeamNode } from "@miragon/team-topologies-schema-model";

import { SIDE_GAP, TeamArrangement } from "./arrangement.js";
import type { Slots } from "./beside-lanes.js";
import { Box } from "./box.js";
import { ById } from "./by-id.js";
import type { DrawnStacks } from "./drawn-stacks.js";
import { LaneGrid } from "./lane-grid.js";
import { ListsByKey } from "./lists-by-key.js";
import type { ServedLanes } from "./served-lanes.js";
import type { Ties } from "./ties.js";

/** a team to draw under an extension, and the first place it may have there */
interface Under {
  readonly id: string;
  readonly start: Rect;
}

/** the stacks of a drawing and whom its platforms serve, which tell the further ones */
interface Stacks {
  readonly drawn: DrawnStacks;
  readonly served: ServedLanes;
}

export class LaneExtensions {
  readonly #teams: ReadonlyMap<string, TeamNode>;
  readonly #ties: Ties;
  /** a lane may have thousands */
  readonly #under = new Map<string, TeamNode[]>();
  /** the lanes of each further platform, top to bottom, and the platforms by the lowest of these and by the others */
  readonly #further = new Map<string, readonly string[]>();
  readonly #hanging = new ListsByKey<TeamNode>();
  readonly #carried = new ListsByKey<TeamNode>();
  /** those lanes by the platform */
  readonly further: ReadonlyMap<string, readonly string[]> = this.#further;

  /** `teams`: where they stand, of a topology or a batch's scene; `stacks`: for the further platforms, which no other knows */
  constructor(teams: readonly TeamNode[], ties: Ties, stacks?: Stacks) {
    this.#teams = new Map(teams.map((t) => [t.id, t]));
    this.#ties = ties;
    if (stacks !== undefined) for (const team of teams) this.#extend(team, stacks);
  }

  #extend(team: TeamNode, { drawn, served }: Stacks): void {
    if (team.type !== "platform") return;
    const { id, position } = team;
    const over = [...new Set([...served.lanesOf(id), ...this.#ties.of(id, "above")])]
      .flatMap((lane) => this.#teams.get(lane) ?? [])
      .filter((lane) => lane.type === "stream-aligned" && drawn.isRow(lane.id))
      .sort((a, b) => a.position.y - b.position.y || ById.compare(a, b));
    const lowest = over.at(-1);
    // one that starts with its lanes is none: its stack is not asked, for the time that takes in a large drawing
    if (lowest === undefined || position.x <= lowest.position.x) return;
    if (!drawn.isFurther(team, lowest.id)) return;
    const lanes = over.map((lane) => lane.id);
    this.#further.set(id, lanes);
    this.#hanging.add(lowest.id, team);
    for (const lane of lanes.slice(0, -1)) this.#carried.add(lane, team);
  }

  /** the teams under the extension of a lane, or that belong there, left to right */
  under(lane: string): readonly TeamNode[] {
    const known = this.#under.get(lane);
    if (known !== undefined) return known;
    const teams = this.#ties.of(lane, "below").map((id) => this.#teams.get(id)!);
    const under = [...teams.filter(LaneExtensions.isExtending), ...this.#hanging.of(lane)].sort(
      LaneExtensions.fromTheLeft,
    );
    this.#under.set(lane, under);
    return under;
  }

  /** the teams under the end of a lane that work with a platform of the row beside them, or with a team there that does: they stay level with that */
  anchoring(lane: string): string[] {
    const isLevel = (id: string): boolean =>
      this.#ties.of(id, "left").some((next) => {
        const isPlatform = this.#teams.get(next)?.type === "platform";
        return isPlatform ? !this.#further.has(next) : isLevel(next);
      });
    const under = this.under(lane).map(({ id }) => id);
    return under.filter(isLevel);
  }

  /** the teams that a lane is extended over, those under the lowest of several lanes too */
  reached(lane: string): readonly TeamNode[] {
    return [...this.under(lane), ...this.#carried.of(lane)].sort(LaneExtensions.fromTheLeft);
  }

  /** whether a team below a lane stands under an extension of that */
  static isExtending({ type }: TeamNode): boolean {
    return !TeamArrangement.isRow(type);
  }

  /** the grid the lanes stand on, or would */
  grid(lanes: readonly TeamNode[]): LaneGrid {
    return LaneGrid.of(
      lanes.map((lane) => {
        const [first] = this.reached(lane.id);
        return { box: Box.of(lane), under: first && Box.of(first) };
      }),
    );
  }

  /** whether all teams below one of the lanes of a stack stand past the end of the others */
  arePast(teams: readonly string[], lanes: readonly string[]): boolean {
    const { right } = this.grid(lanes.flatMap((id) => this.#teams.get(id) ?? []));
    return teams.every((id) => this.#teams.get(id)!.position.x >= right);
  }

  /** draws the teams under the extension of a lane, each in the first free slot; the lane's box, as far as over the last of them */
  static over(lane: Rect, under: readonly Under[], slots: Pick<Slots, "free" | "place">): Box {
    let { right } = new Box(lane);
    for (const { id, start } of under) {
      const box = slots.free(id, start, "right", SIDE_GAP);
      slots.place(id, box);
      right = Math.max(right, box.right);
    }
    return new Box({ ...lane, width: Box.hundredths(right - lane.x) });
  }

  /** the order the teams in one row below the lanes stand in */
  static fromTheLeft(a: TeamNode, b: TeamNode): number {
    return a.position.x - b.position.x || a.position.y - b.position.y || ById.compare(a, b);
  }
}
