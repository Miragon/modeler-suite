/**
 * The stacks of lanes as a drawing has them: stream-aligned teams one above the other, with
 * no platform in between, nor a flow of change unless one platform serves both. What lies
 * under a stack goes up and down with its lowest lane: the platforms, what works with them,
 * and the groups further down.
 */
import type { Rect } from "@miragon/modeler-operations";
import type { FlowShape, TeamNode, TextAnnotation } from "@miragon/team-topologies-schema-model";
import { MAX_LANE_GAP } from "@miragon/team-topologies-schema-model/interactions";

import { STACK_GAP } from "./arrangement.js";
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
  /** those right under the lowest */
  readonly platforms: readonly string[];
}

/** a drawing's teams, its flows, and the notes on nothing */
export interface Drawn {
  readonly teams: readonly TeamNode[];
  readonly flows: readonly FlowShape[];
  readonly notes: readonly TextAnnotation[];
}

export class DrawnStacks {
  readonly #boxes: ReadonlyMap<string, Box>;
  readonly #lanes: ReadonlySet<string>;
  readonly #platforms: ReadonlySet<string>;
  readonly #teams: ReadonlySet<string>;
  readonly #flows: ReadonlySet<string>;
  readonly #index = new BoxIndex<string>();
  /** by a lane, those of its stack: a stack is long, and each of its lanes asks for it */
  readonly #stacked = new Map<string, readonly string[]>();
  readonly #served: ServedLanes;

  constructor({ teams, flows, notes }: Drawn, served: ServedLanes) {
    this.#served = served;
    const all = [...teams, ...flows, ...notes];
    this.#boxes = new Map(all.map((e) => [e.id, Box.of(e)]));
    for (const [id, box] of this.#boxes) this.#index.add(box, id);
    const idsOf = (type: TeamNode["type"]) =>
      new Set(teams.filter((t) => t.type === type).map((t) => t.id));
    this.#lanes = idsOf("stream-aligned");
    this.#platforms = idsOf("platform");
    this.#teams = new Set(teams.map((t) => t.id));
    this.#flows = new Set(flows.map((f) => f.id));
  }

  /** where an element stood */
  box(id: string): Box {
    return this.#boxes.get(id)!;
  }

  /** whether it was a lane or a platform */
  isRow(id: string): boolean {
    return this.#lanes.has(id) || this.#platforms.has(id);
  }

  /** what stood in a rect */
  in(rect: Rect): string[] {
    return this.#index.all(rect).map((hit) => hit.value);
  }

  /** the stack a lane stands in */
  of(lane: string): DrawnStack {
    const lanes = this.#lanesWith(lane);
    const lowest = lanes.at(-1)!;
    const platforms = this.#beyond(lowest, "below").filter(
      (id) => this.#platforms.has(id) && this.#isUnder(id, lowest),
    );
    return { lanes, platforms };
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
    return this.nearest(platform, "above") === lane || this.#served.lanesOf(platform).has(lane);
  }

  /** the lane, platform or flow next to one, if any */
  nearest(id: string, side: "above" | "below"): string | undefined {
    // further and further, as most have one close by and a large drawing holds thousands
    for (let reach = NEAR; reach < 4 * BOUND; reach *= 4) {
      const [first, ...others] = this.#beyond(id, side, reach)
        .filter((other) => this.isRow(other) || this.#flows.has(other))
        .sort((a, b) => this.#gap(id, side, a) - this.#gap(id, side, b));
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
  under(top: string, ties: Ties, isOwn: (id: string) => boolean): string[] {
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
      for (const other of id === top ? below : [...below, ...ties.all(id), ...stack]) {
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
    const next = this.nearest(lane, side);
    if (next === undefined || !this.#lanes.has(next)) return undefined;
    const back = side === "above" ? "below" : "above";
    if (this.nearest(next, back) !== lane) return undefined;
    const gap = this.#gap(lane, side, next);
    if (gap >= PLATFORM_ROOM) return undefined;
    // a team between them, like one that a retype made another type, parts them
    const between = this.#beyond(next, back, gap).filter((id) => this.#teams.has(id));
    return this.#beyond(lane, side, gap).some((id) => between.includes(id)) ? undefined : next;
  }

  /** what stands wholly above or below an element, over some of its width, and no further than `reach` */
  #beyond(id: string, side: "above" | "below", reach = 2 * BOUND): string[] {
    const { x, y, width, bottom } = this.box(id);
    const top = side === "above" ? y - reach : bottom;
    return this.in({ x, y: top, width, height: reach }).filter((other) => {
      const box = this.box(other);
      return side === "above" ? box.bottom <= y : box.y >= bottom;
    });
  }
}
