/**
 * The stacks of lanes as a drawing has them: stream-aligned teams one above the other, with
 * no platform in between, nor a flow of change unless one platform serves both. What lies
 * under a stack goes up and down with its lowest lane: the platforms, what works with them,
 * and the groups further down.
 */
import type { Rect } from "@miragon/modeler-operations";
import type { FlowShape, TeamNode, TextAnnotation } from "@miragon/team-topologies-schema-model";
import { MAX_LANE_GAP, surrounds } from "@miragon/team-topologies-schema-model/interactions";

import { LANE_GAP, STACK_GAP } from "./arrangement.js";
import { BOUND } from "./bounds.js";
import { Box } from "./box.js";
import { BoxIndex } from "./box-index.js";
import { PLATFORM_HEIGHT } from "./lane-grid.js";
import type { ServedLanes } from "./served-lanes.js";
import type { Ties } from "./ties.js";

/** how far the search for what is next to an element looks at first */
const NEAR = 1024;

/** the gap between two lanes in which a platform of the upper ones has its place: they stay two stacks where it is gone */
const PLATFORM_ROOM = STACK_GAP + PLATFORM_HEIGHT + MAX_LANE_GAP;

export interface DrawnStack {
  /** top to bottom */
  readonly lanes: readonly string[];
  /** those right under the lowest, but for a further one (`isFurther`) */
  readonly platforms: readonly string[];
}

/** a drawing's teams, its flows, and the notes on nothing */
export interface Drawn {
  readonly teams: readonly TeamNode[];
  /** the lanes that left a grouping as its last ones: that takes up the place where they stood */
  readonly left?: readonly TeamNode[];
  readonly flows: readonly FlowShape[];
  readonly notes: readonly TextAnnotation[];
}

export class DrawnStacks {
  readonly #boxes: ReadonlyMap<string, Box>;
  readonly #left: ReadonlyMap<string, Box>;
  readonly #lanes: ReadonlySet<string>;
  readonly #platforms: ReadonlySet<string>;
  readonly #teams: ReadonlySet<string>;
  readonly #flows: ReadonlySet<string>;
  readonly #index = new BoxIndex<string>();
  /** by a lane, those of its stack: a stack is long, and each of its lanes asks for it */
  readonly #stacked = new Map<string, readonly string[]>();
  /** where the shortest lane of each stack ends, and the platforms under it */
  readonly #ends = new Map<readonly string[], number>();
  readonly #under = new Map<readonly string[], readonly string[]>();
  /** what is next to a platform above it: each stack of a wide drawing asks for all that stand below it */
  readonly #over = new Map<string, string | undefined>();
  readonly #served: ServedLanes;
  readonly #ties: Ties;
  readonly #apart: number;

  /** `apart`: the gap from which two lanes stand in two stacks, whatever is between them */
  constructor(
    { teams, left = [], flows, notes }: Drawn,
    served: ServedLanes,
    ties: Ties,
    apart = PLATFORM_ROOM,
  ) {
    this.#served = served;
    this.#ties = ties;
    this.#apart = apart;
    const all = [...teams, ...flows, ...notes];
    this.#boxes = new Map(all.map((e) => [e.id, Box.of(e)]));
    this.#left = new Map(left.map((lane) => [lane.id, Box.of(lane)]));
    for (const [id, box] of this.#boxes) this.#index.add(box, id);
    const idsOf = (type: TeamNode["type"]) =>
      new Set(teams.filter((t) => t.type === type).map((t) => t.id));
    this.#lanes = idsOf("stream-aligned");
    this.#platforms = idsOf("platform");
    this.#teams = new Set(teams.map((t) => t.id));
    this.#flows = new Set(flows.map((f) => f.id));
  }

  /** whether it is a team of these: a grouping is none, nor a lane that left it as its last one */
  has(id: string): boolean {
    return this.#teams.has(id);
  }

  /** where an element stood */
  box(id: string): Box {
    return (this.#boxes.get(id) ?? this.#left.get(id))!;
  }

  /** whether it was a lane */
  isLane(id: string): boolean {
    return this.#lanes.has(id);
  }

  /** whether it was a lane or a platform */
  isRow(id: string): boolean {
    return this.#lanes.has(id) || this.#platforms.has(id);
  }

  /** what stood in a rect */
  in(rect: Rect): string[] {
    return this.#index.all(rect).map((hit) => hit.value);
  }

  /** whether it lies on another team, as one drawn into that does */
  isOnTeam(id: string): boolean {
    return this.in(this.box(id)).some((other) => other !== id && this.#teams.has(other));
  }

  /** the teams drawn into one */
  inside(id: string): string[] {
    const box = this.box(id);
    return this.in(box).filter(
      (other) => other !== id && this.#teams.has(other) && surrounds(box, this.box(other)),
    );
  }

  /** whether there is room for another platform between one and the lane over it */
  hasRoomOver(platform: string): boolean {
    const over = this.nearest(platform, "above");
    if (over === undefined || !this.#lanes.has(over)) return false;
    return this.#gap(over, "below", platform) >= STACK_GAP + PLATFORM_HEIGHT + LANE_GAP;
  }

  /** the stack a lane stands in */
  of(lane: string): DrawnStack {
    const lanes = this.#lanesWith(lane);
    const platforms = this.#under.get(lanes) ?? this.#platformsUnder(lanes);
    this.#under.set(lanes, platforms);
    return { lanes, platforms };
  }

  #platformsUnder(lanes: readonly string[]): readonly string[] {
    const lowest = lanes.at(-1)!;
    const under = this.#beyond(lowest, "below").filter(
      (id) => this.#platforms.has(id) && this.#isUnder(id, lowest),
    );
    const platforms = under.filter((id) => !this.#isPast(this.box(id), lanes));
    return platforms.length > 0 ? platforms : under;
  }

  /**
   * Whether a platform that serves a lane, or works with it from below, is a further one of its stack: it
   * stands past the end of a lane, right of the platform under all of them, and so serves the others alone
   */
  isFurther(platform: TeamNode, lane: string): boolean {
    // most stand under all lanes, which is known sooner than what else does
    const isPast = this.#isPast(Box.of(platform), this.#lanesWith(lane));
    return isPast && !this.of(lane).platforms.includes(platform.id);
  }

  #isPast({ x }: Rect, lanes: readonly string[]): boolean {
    const end = this.#ends.get(lanes) ?? Math.min(...lanes.map((id) => this.box(id).right));
    this.#ends.set(lanes, end);
    return x >= end;
  }

  /** a lane and those stacked with it, top to bottom */
  #lanesWith(lane: string): readonly string[] {
    const known = this.#stacked.get(lane);
    if (known !== undefined) return known;
    const lanes = [lane];
    for (let up = this.#next(lane, "above"); up !== undefined; up = this.#next(up, "above"))
      lanes.unshift(up);
    for (let low = this.#next(lane, "below"); low !== undefined; low = this.#next(low, "below"))
      lanes.push(low);
    for (const id of lanes) this.#stacked.set(id, lanes);
    return lanes;
  }

  /** right under the lane, or under another one next to it and serving both */
  #isUnder(platform: string, lane: string): boolean {
    if (this.#served.lanesOf(platform).has(lane)) return true;
    if (!this.#over.has(platform)) this.#over.set(platform, this.nearest(platform, "above"));
    return this.#over.get(platform) === lane;
  }

  /** the lane, platform or flow next to one, if any; `right`: how far it counts, where not up to its end */
  nearest(id: string, side: "above" | "below", right?: number): string | undefined {
    // further and further, as most have one close by and a large drawing holds thousands
    for (let reach = NEAR; reach < 4 * BOUND; reach *= 4) {
      const [first, ...others] = this.#beyond(id, side, reach, right)
        .filter((other) => this.isRow(other) || this.#flows.has(other))
        .sort((a, b) => this.#gap(id, side, a) - this.#gap(id, side, b) || (a < b ? -1 : 1));
      if (first === undefined) continue;
      // one beside the stack may stand over the end of a lane that is extended, nearer than the next of the
      // stack; one further off than a stack reaches is not asked, nor anything without a close one, for the time it takes
      const close = others.filter((other) => this.#gap(id, side, other) <= MAX_LANE_GAP);
      if (close.length === 0) return first;
      return [first, ...close].find((other) => this.#served.areTogether(id, other)) ?? first;
    }
    return undefined;
  }

  #gap(id: string, side: "above" | "below", other: string): number {
    const [from, to] = [this.box(id), this.box(other)];
    return Box.hundredths(side === "above" ? from.y - to.bottom : to.y - from.bottom);
  }

  /** what stands under `top`, with all that works with it, a lane with its stack; `isOwn`: what does not go with it */
  under(top: string, isOwn: (id: string) => boolean): string[] {
    const along = new Set<string>();
    const from = [top];
    // what lies under one that was searched lies under the other too: without that a large drawing takes too long
    const searched: Box[] = [];
    for (let id = from.pop(); id !== undefined; id = from.pop()) {
      const box = this.box(id);
      const isSearched = searched.some(
        (above) => above.x <= box.x && above.right >= box.right && above.bottom <= box.bottom,
      );
      if (!isSearched) searched.push(box);
      const stack = this.#lanes.has(id) ? this.#lanesWith(id) : [];
      const below = isSearched ? [] : this.#beyond(id, "below");
      for (const other of id === top ? below : [...below, ...this.#ties.all(id), ...stack]) {
        // the grouping of lanes that a team works with stands in no stack
        if (along.has(other) || other === top || !this.#boxes.has(other) || isOwn(other)) continue;
        if (this.#isOver(other, top)) continue;
        along.add(other);
        from.push(other);
      }
    }
    return [...along];
  }

  /** whether a lane or platform stands over another one: a team at their side may work with both, and what is further up stays */
  #isOver(id: string, row: string): boolean {
    const [box, under] = [this.box(id), this.box(row)];
    const isAcross = box.x < under.right && under.x < box.right;
    return this.isRow(id) && isAcross && box.y < under.bottom;
  }

  /** the lane next to a lane in its stack */
  #next(lane: string, side: "above" | "below"): string | undefined {
    const next = this.#beside(lane, side);
    if (next === undefined || !this.#lanes.has(next)) return undefined;
    const back = side === "above" ? "below" : "above";
    if (this.#beside(next, back) !== lane) return undefined;
    const gap = this.#gap(lane, side, next);
    if (gap >= this.#apart) return undefined;
    // a team between them, like one that a retype made another type, parts them
    const between = this.#beyond(next, back, gap).filter((id) => this.#teams.has(id));
    return this.#beyond(lane, side, gap).some((id) => between.includes(id)) ? undefined : next;
  }

  /**
   * The nearest to a lane, but for a platform that it has under its end alone: the stack goes on
   * with the next lane, which ends before that platform
   */
  #beside(lane: string, side: "above" | "below"): string | undefined {
    const next = this.nearest(lane, side);
    if (next === undefined) return next;
    const { x } = this.box(next);
    const isUnder = this.#platforms.has(next) && this.#ties.of(lane, "below").includes(next);
    if (!isUnder || x <= this.box(lane).x) return next;
    return this.nearest(lane, side, x);
  }

  /** what stands wholly above or below an element, over some of its width up to `end`, and no further than `reach` */
  #beyond(id: string, side: "above" | "below", reach = 2 * BOUND, end?: number): string[] {
    const { x, y, right, bottom } = this.box(id);
    const top = side === "above" ? y - reach : bottom;
    const width = Box.hundredths((end ?? right) - x);
    return this.in({ x, y: top, width, height: reach }).filter((other) => {
      const box = this.box(other);
      return side === "above" ? box.bottom <= y : box.y >= bottom;
    });
  }
}
