/**
 * The interactions of two lanes, once a batch gave the lanes their places. A lane that a
 * platform does not serve stands further from the one below the break than an interaction is
 * high: one between the two gets as high as the gap needs, and as low as its mode makes it
 * again once they stand closer. So does the triangle of a platform on a lane that is not the
 * lowest. Where the two changed places it goes on between them, as that of a lane and a team
 * that changed sides does.
 */
import { cut, EngineRefusal } from "@miragon/modeler-operations";
import { facing, type InteractionEnds } from "@miragon/team-topologies-schema-model/interactions";
import { INTERACTION_MODE_SPECS } from "@miragon/team-topologies-schema-model";

import { STACK_GAP } from "./arrangement.js";
import { Box } from "./box.js";
import type { InteractionShape } from "./draft.js";
import type { Pair } from "./ends.js";
import type { LaneAsks } from "./lane-asks.js";
import { BREAK_GAP } from "./lane-grid.js";
import type { BatchParts } from "./parts.js";
import type { Scene } from "./scene.js";

/** how far an interaction reaches into both lanes: as far as a platform's triangle does */
const INTO_LANES = INTERACTION_MODE_SPECS["x-as-a-service"].defaultSize.height - STACK_GAP;

export class LanePairs {
  readonly #parts: BatchParts;
  readonly #scene: Scene;
  readonly #before: ReadonlyMap<string, Box>;
  readonly #reseated = new Set<string>();
  /** those that got another size or other ends, which the report says */
  readonly reseated: ReadonlySet<string> = this.#reseated;

  /** `before`: where everything stood */
  constructor(parts: BatchParts, scene: Scene, before: ReadonlyMap<string, Box>) {
    this.#parts = parts;
    this.#scene = scene;
    this.#before = before;
  }

  /** `still`: what the interactions connect that the ops left */
  run(asks: LaneAsks, still: ReadonlyMap<string, InteractionEnds>): void {
    const { draft } = this.#parts;
    // a new lane that took the id of one stands elsewhere, and the triangle of that is gone (triangles.ts)
    const isLane = (id: string): boolean =>
      asks.typeOf(id) === "stream-aligned" && !asks.leaving.has(id) && this.#before.has(id);
    for (const { id, ends } of asks.pairs)
      if (ends.every((lane) => this.#scene.isPlaced(lane)))
        this.#fit(draft.interaction(id), this.#gapOf(ends));
    for (const [id, { between, arrangement, provider }] of still) {
      if (between === undefined) continue;
      const areLanes = between.every(isLane);
      const isJoining = areLanes && between.some((lane) => asks.joining.has(lane));
      if (arrangement !== "stacked" && !isJoining) {
        this.#turn(id, between);
        continue;
      }
      const sits = this.#parts.connections.before.get(id)?.between?.[0];
      // a new lane that took the id of one has its triangle from triangles.ts
      const isOn = provider !== undefined && sits === between[0] && this.#before.has(sits);
      if (asks.typeOf(between[1]) === "platform" && isOn)
        this.#lengthen(draft.interaction(id), between);
      if (!areLanes) continue;
      if (this.#fell(between[0]) !== this.#fell(between[1]))
        this.#keep(draft.interaction(id), between, provider !== undefined);
    }
  }

  #fell(lane: string): number {
    return Box.shift(this.#before.get(lane)!, this.#scene.box(lane)).dy;
  }

  /** one that the topology had, on lanes that stand otherwise to each other now */
  #keep(shape: InteractionShape, was: Pair, isService: boolean): void {
    const { id } = shape;
    const [a, b] = was;
    const isTurned = !isService && this.#scene.box(a).y > this.#scene.box(b).y;
    const pair: Pair = isTurned ? [b, a] : was;
    this.#parts.connections.reseat(id, pair, "stacked");
    const { height } = shape.size;
    this.#fit(shape, this.#gapOf(pair), this.#gapOf(was, this.#before));
    if (!this.#scene.seatOn(pair, shape.size).ok) throw this.#parted(id, pair);
    const isResized = shape.size.height !== height;
    if (!isTurned && !isResized) return;
    const size = isResized ? ", as high as the gap between them needs" : "";
    this.#say(id, pair, size);
  }

  /** one of a team that went to the other side of its lanes (lane-sides.ts) */
  #turn(id: string, [left, right]: Pair): void {
    if (this.#scene.box(left).x <= this.#scene.box(right).x) return;
    this.#parts.connections.reseat(id, [right, left]);
    this.#say(id, [right, left]);
  }

  #say(id: string, pair: Pair, size = ""): void {
    this.#reseated.add(id);
    this.#parts.report.changed(
      id,
      `re-seated ${cut(id)} on ${cut(pair[0])} and ${cut(pair[1])}${size}`,
    );
  }

  /** a triangle of a platform that reaches a lane past the lowest one, where that is further away now (triangles.ts) */
  #lengthen(shape: InteractionShape, pair: Pair): void {
    const [was, gap] = [this.#gapOf(pair, this.#before), this.#gapOf(pair)];
    if (was === undefined || gap === undefined || was === gap) return;
    shape.size = { ...shape.size, height: LanePairs.#heightOver(gap, shape) };
    const y = Box.hundredths(this.#scene.box(pair[0]).bottom - INTO_LANES / 2);
    shape.position = { ...shape.position, y };
    this.#say(shape.id, pair, ", as high as the gap between them needs");
  }

  /** the gap between two lanes, one above the other */
  #gapOf([a, b]: Pair, boxes?: ReadonlyMap<string, Box>): number | undefined {
    const at = (id: string): Box => boxes?.get(id) ?? this.#scene.box(id);
    const face = facing(at(a), at(b));
    if (face?.arrangement !== "stacked") return undefined;
    return Box.hundredths(face.gap[1] - face.gap[0]);
  }

  /** over the break, not over a wider gap; `was`: the one it was drawn in, where the topology had it */
  #fit(shape: InteractionShape, gap: number | undefined, was?: number): void {
    if (gap === undefined || gap > BREAK_GAP) return;
    const { height } = shape.size;
    const isStretched = was !== undefined && height === LanePairs.#across(was);
    if (height > gap && !isStretched) return;
    shape.size = { ...shape.size, height: LanePairs.#heightOver(gap, shape) };
  }

  /** as high as the gap needs, and no lower than its mode makes it */
  static #heightOver(gap: number, { mode }: InteractionShape): number {
    return Math.max(INTERACTION_MODE_SPECS[mode].defaultSize.height, LanePairs.#across(gap));
  }

  /** how high an interaction is that reaches over a gap */
  static #across(gap: number): number {
    return Math.ceil(gap) + INTO_LANES;
  }

  #parted(id: string, pair: Pair): EngineRefusal {
    const what =
      `the lanes that this batch asks for would part ${cut(id)} from ${cut(pair[0])} and ${cut(pair[1])}; ` +
      this.#parts.connections.wayPast(id);
    return new EngineRefusal("pair-broken", what, "model", { ids: [id, ...pair] });
  }
}
