/**
 * Where the Team Topology engine puts what a batch adds or moves
 * (docs/local-designiq-phase-2.md, 3.5 and 4.4): after the batch's model
 * operations, one deterministic placement pass in op order (pass.ts), worked out
 * on a scene and written into the topology once every request has its place. Pure.
 * Where the stream-aligned teams are lanes, lane-batch.ts has drawn those and what
 * goes with them before: the pass finds them where they stay, and does the rest.
 *
 * - **What a batch adds** goes next to its hint's neighbour, else by its kind
 *   (arrivals.ts, default-places.ts), past what is in the way; the next column or
 *   lane pushes that aside instead (next-stream.ts, push.ts).
 * - **What it moves** goes next to a neighbour, never past it (moves.ts), into the
 *   slot an add's hint takes too (neighbour-slots.ts).
 * - **What it connects** is seated on its two teams (connects.ts), for which a
 *   platform may widen (widening.ts).
 * - **Every pair stays:** after the pass each interaction connects the teams it
 *   connected, in the same order, or the batch is `pair-broken` (pair-check.ts).
 * - **A team drawn around others keeps them** (grouping.ts): no push and no widening
 *   parts them, and the outer team moves only with all of them. Only a move that
 *   names an inner team takes it out, and no refusal offers one that does.
 * - **A refusal offers an op to send instead** only where that op would itself pass:
 *   another side (other-sides.ts), a move to send first (first-moves.ts).
 *
 * No team is resized but a platform that widens, and nothing goes outside the
 * engine's bounds (bounds.ts). Every line names ids cut as the outline cuts them,
 * never a number of the file.
 */
import type { InteractionEnds } from "@miragon/team-topologies-schema-model/interactions";

import { cut } from "@miragon/modeler-operations";

import { TeamArrangement } from "./arrangement.js";
import type { OfferedBatches } from "./offered-batches.js";
import { PlacementPass } from "./pass.js";
import { type PlaceRequest, RequestRefusals } from "./requests.js";
import { Scene } from "./scene.js";
import type { TopologyDraft } from "./topology-draft.js";

/** the topology with the ops done, what of it has no place yet or leaves its own, and what the stream-aligned teams were arranged as before */
type DraftToPlace = Pick<TopologyDraft, "doc" | "unplaced" | "leaving" | "began">;

export class Placement {
  readonly #draft: DraftToPlace;
  readonly #before: ReadonlyMap<string, InteractionEnds>;

  /** `before`: the interactions' ends before the batch */
  constructor(draft: DraftToPlace, before: ReadonlyMap<string, InteractionEnds>) {
    this.#draft = draft;
    this.#before = before;
  }

  /**
   * Gives every element of the topology its place and answers the format lines.
   * Throws the refusal of the first request it cannot place, the topology as it was.
   * `offered`: the batches it may offer to send, every one that this pass knows of without that.
   */
  run(requests: readonly PlaceRequest[], offered?: OfferedBatches): string[] {
    const { doc, unplaced, began, leaving } = this.#draft;
    const scene = Scene.of(doc, unplaced, began, leaving);
    const pass = new PlacementPass(doc, scene, {
      place: (copy, work) => {
        new PlacementPass(doc, copy).run(work);
        if (scene.areLanes) this.#checkLanes(scene, copy);
      },
      helps: (offer) => offered === undefined || offered.has(offer),
    });
    const lines = pass.run({ requests, before: this.#before });
    scene.write();
    return lines;
  }

  /** no refusal offers to move a lane or a platform, which would end what the stack says of the two */
  #checkLanes(scene: Scene, copy: Scene): void {
    const { doc, unplaced } = this.#draft;
    for (const { id, type } of doc.nodes) {
      if (TeamArrangement.isRow(type) && !unplaced.has(id) && !scene.box(id).is(copy.box(id)))
        throw new RequestRefusals(undefined).refusal(
          "no-room",
          `${cut(id)} left its place`,
          "model",
        );
    }
  }
}
