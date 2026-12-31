/**
 * The interactions of two lanes, once a batch gave the lanes their places. A lane that a
 * platform does not serve stands further from the one below the break than an interaction is
 * high: one between the two gets as high as the gap needs, and as low as its mode makes it
 * again once they stand closer. So does the triangle of a platform on a lane that is not the
 * lowest. Where the two changed places it goes on between them, as that of a lane and a team
 * that changed sides does, or a platform that it stood over.
 */
import { cut, EngineRefusal } from "@miragon/modeler-operations";
import { facing, type InteractionEnds } from "@miragon/team-topologies-schema-model/interactions";

import { TeamArrangement } from "./arrangement.js";
import { Box } from "./box.js";
import type { InteractionShape } from "./draft.js";
import type { Pair } from "./ends.js";
import type { LaneAsks } from "./lane-asks.js";
import { BREAK_GAP, INTO_LANES, LaneGrid } from "./lane-grid.js";
import type { BatchParts } from "./parts.js";
import type { Scene } from "./scene.js";

export class LanePairs {
  readonly #parts: BatchParts;
  readonly #scene: Scene;
  readonly #before: ReadonlyMap<string, Box>;
  readonly #stood: ReadonlyMap<string, Box>;
  readonly #reseated = new Set<string>();
  /** those that got another size or other ends, which the report says */
  readonly reseated: ReadonlySet<string> = this.#reseated;

  /** `stood`: where everything stood, `before`: of that what the ops left */
  constructor(
    parts: BatchParts,
    scene: Scene,
    { stood, before }: Readonly<Record<"stood" | "before", ReadonlyMap<string, Box>>>,
  ) {
    this.#parts = parts;
    this.#scene = scene;
    this.#stood = stood;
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
    // a team that works with a lane too may stand far over the platform (hub-teams.ts)
    for (const { request } of asks.over)
      if (request.ends.every((team) => this.#scene.isPlaced(team)))
        this.#fit(draft.interaction(request.id), this.#gapOf(request.ends), { most: Infinity });
    for (const [id, { between, arrangement, provider }] of still) {
      if (between === undefined) continue;
      const areLanes = between.every(isLane);
      const isJoining = areLanes && between.some((lane) => asks.joining.has(lane));
      const isLevel = provider === undefined && this.#areMates(between);
      if (isLevel || (arrangement !== "stacked" && !isJoining)) {
        this.#turn(id, between, arrangement === "stacked");
        continue;
      }
      const sits = this.#parts.connections.before.get(id)?.between?.[0];
      // a new lane that took the id of one has its triangle from triangles.ts, as another lane has
      const isOn = sits === between[0] && this.#before.has(sits);
      const isService = provider !== undefined && sits !== undefined;
      if (isService && !isOn) this.#reach(draft.interaction(id), [sits, between[1]], between);
      else if (isService && asks.typeOf(between[1]) === "platform")
        this.#lengthen(draft.interaction(id), between);
      // one of a lane that stood over a platform and goes below it
      const isUnder = provider === undefined && asks.joining.has(between[0]);
      if (!areLanes && !isUnder) continue;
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
    this.#fit(shape, this.#gapOf(pair), { was: this.#gapOf(was, this.#before) });
    if (!this.#scene.seatOn(pair, shape.size).ok) throw this.#parted(id, pair);
    const isResized = shape.size.height !== height;
    if (!isTurned && !isResized) return;
    const size = isResized ? ", as high as the gap between them needs" : "";
    this.#say(id, pair, size);
  }

  /** whether two teams that are no lanes stood one above the other and stand side by side now (side-mates.ts) */
  #areMates(pair: Pair): boolean {
    const teams = pair.flatMap((id) => this.#scene.team(id) ?? []);
    const [a, b] = teams.flatMap((team) =>
      TeamArrangement.isRow(team.type) ? [] : [Box.of(team)],
    );
    if (a === undefined || b === undefined) return false;
    return facing(a, b)?.arrangement === "side-by-side";
  }

  /** one of a team that went to the other side of its lanes (lane-sides.ts), or beside the other one */
  #turn(id: string, was: Pair, isStacked: boolean): void {
    const [a, b] = was;
    const isTurned = this.#scene.box(a).x > this.#scene.box(b).x;
    if (!isTurned && !isStacked) return;
    const pair: Pair = isTurned ? [b, a] : was;
    this.#parts.connections.reseat(id, pair, "side-by-side");
    this.#say(id, pair);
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
    const [dx, aside] = pair.map(
      (id) => Box.shift(this.#before.get(id)!, this.#scene.box(id)).dx,
    ) as [number, number];
    // a platform that went under the end of the lane takes its triangle along (follow.ts)
    if (aside !== 0 && aside !== dx) return;
    const { height } = shape.size;
    this.#stretch(shape, pair, gap);
    // a team over the platform may have gone to a lane beside it (hub-teams.ts)
    shape.position = { ...shape.position, x: Box.hundredths(shape.position.x + dx) };
    const size = height === shape.size.height ? "" : ", as high as the gap between them needs";
    this.#say(shape.id, pair, size);
  }

  /** a triangle on another lane than before: a team may stand between it and the platform there, or no longer (hub-teams.ts); its line is that of triangles.ts */
  #reach(shape: InteractionShape, pair: Pair, was: Pair): void {
    const { height } = shape.size;
    const gap = this.#gapOf(pair);
    this.#fit(shape, gap, { was: this.#gapOf(was, this.#stood), most: Infinity });
    if (gap === undefined) return;
    // one that a person made higher than its gap may go past the platform here
    const past = gap + INTO_LANES / 2 + this.#scene.box(pair[1]).height;
    if (shape.size.height === height && height < past) return;
    this.#stretch(shape, pair, gap);
    this.#reseated.add(shape.id);
  }

  #stretch(shape: InteractionShape, [upper]: Pair, gap: number): void {
    shape.size = { ...shape.size, height: LaneGrid.heightOver(gap, shape.mode) };
    const y = Box.hundredths(this.#scene.box(upper).bottom - INTO_LANES / 2);
    shape.position = { ...shape.position, y };
  }

  /** the gap between two lanes, one above the other */
  #gapOf([a, b]: Pair, boxes?: ReadonlyMap<string, Box>): number | undefined {
    const at = (id: string): Box => boxes?.get(id) ?? this.#scene.box(id);
    const face = facing(at(a), at(b));
    if (face?.arrangement !== "stacked") return undefined;
    return Box.hundredths(face.gap[1] - face.gap[0]);
  }

  /** over the break, not over a gap wider than `most`; `was`: the one it was drawn in, where the topology had it */
  #fit(
    shape: InteractionShape,
    gap: number | undefined,
    { was, most = BREAK_GAP }: { readonly was?: number | undefined; readonly most?: number } = {},
  ): void {
    if (gap === undefined || gap > most) return;
    const { height } = shape.size;
    const isStretched = was !== undefined && LaneGrid.isStretched(height, was);
    if (height > gap && !isStretched) return;
    shape.size = { ...shape.size, height: LaneGrid.heightOver(gap, shape.mode) };
  }

  #parted(id: string, pair: Pair): EngineRefusal {
    const what =
      `the lanes that this batch asks for would part ${cut(id)} from ${cut(pair[0])} and ${cut(pair[1])}; ` +
      this.#parts.connections.wayPast(id);
    return new EngineRefusal("pair-broken", what, "model", { ids: [id, ...pair] });
  }
}
