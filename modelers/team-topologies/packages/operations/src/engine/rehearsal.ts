/**
 * A copy of the placement pass that tries requests on a scene of its own: no
 * refusal offers an op to send instead that would be refused in turn. A pass hands
 * its parts the copy; in the copy itself there is none, so an offer is never tried
 * out of an offer. What the copy lets pass is tried once more as the batch it makes
 * (offered-batches.ts).
 */
import type { InteractionEnds } from "@miragon/team-topologies-schema-model/interactions";

import type { OpSkeleton, PlaceRequest } from "./requests.js";
import type { Scene } from "./scene.js";

/** what a placement pass is asked for */
export interface PassWork {
  readonly requests: readonly PlaceRequest[];
  /** the ends the interactions had before the batch */
  readonly before: ReadonlyMap<string, InteractionEnds>;
  /** whether an element the batch added and no request here names stays without a place */
  readonly areAlone?: boolean;
}

/** an op that a refusal offers */
export interface Offer {
  readonly send: OpSkeleton;
  /** the op of the batch that it is sent for */
  readonly op: number;
  /** whether that op is sent after it, and not left out */
  readonly isFirst?: boolean;
}

export interface Rehearsal {
  /** does the work on `scene` and throws what the pass throws */
  place(scene: Scene, work: PassWork): void;
  /** whether the batch is one to send with the offer in it */
  helps(offer: Offer): boolean;
}
