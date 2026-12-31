/**
 * The op to send instead of an add or a move next to a neighbour that is refused:
 * the same op with the first other side, in a Context Map's `near` order, where it
 * passes and changes something. None where the op names an id a line cuts, or where
 * it takes a team out of the one drawn around it.
 */
import type { InteractionEnds } from "@miragon/team-topologies-schema-model/interactions";
import { isEngineRefusal, NEAR, type Side, whole } from "@miragon/modeler-operations";

import type { KeptPairs } from "./kept-pairs.js";
import type { Offer, Rehearsal } from "./rehearsal.js";
import type { AddRequest, Anchor, MoveRequest, OpSkeleton, PlaceRequest } from "./requests.js";
import type { Scene } from "./scene.js";

/** an op next to a neighbour, and the elements it places or moves */
interface HintedOp {
  readonly op: number | undefined;
  readonly hint: Anchor;
  readonly skeleton: OpSkeleton | undefined;
  readonly moving: readonly string[];
}

class SideSearch {
  readonly #from: Scene;
  readonly #tryOn: (fork: Scene, hint: Anchor) => void;
  readonly #helps: (offer: Offer) => boolean;

  /** `tryOn`: runs the op with another hint on a fork of `from` and throws where it is refused; `helps`: rehearsal.ts */
  constructor(
    from: Scene,
    tryOn: (fork: Scene, hint: Anchor) => void,
    helps: (offer: Offer) => boolean,
  ) {
    this.#from = from;
    this.#tryOn = tryOn;
    this.#helps = helps;
  }

  first({ op, hint, skeleton, moving }: HintedOp): OpSkeleton | undefined {
    const { side, anchor } = hint;
    if (skeleton === undefined || !whole(anchor) || this.#takesOut(moving)) return undefined;
    const named = Array.isArray(skeleton.ids) ? (skeleton.ids as unknown[]) : [];
    if (!named.every((id) => typeof id === "string" && whole(id))) return undefined;
    for (const other of NEAR) {
      if (other === side || op === undefined || !this.#passes(other, anchor, moving)) continue;
      const send = { ...skeleton, [other]: anchor };
      if (this.#helps({ send, op })) return send;
    }
    return undefined;
  }

  #takesOut(moving: readonly string[]): boolean {
    return moving.some((id) => this.#from.around(id).some((outer) => !moving.includes(outer)));
  }

  #passes(side: Side, anchor: string, moving: readonly string[]): boolean {
    const fork = this.#from.fork();
    try {
      this.#tryOn(fork, { side, anchor });
    } catch (e) {
      if (isEngineRefusal(e)) return false;
      throw e;
    }
    // a side where all of it stands already changes nothing
    return !moving.every((id) => this.#staysIn(fork, id));
  }

  #staysIn(fork: Scene, id: string): boolean {
    const [was, is] = [this.#from.box(id), fork.box(id)];
    return this.#from.isPlaced(id) && was.x === is.x && was.y === is.y;
  }
}

/** for a request that finds no room: tried alone, from where the pass stands */
export class OtherSides {
  readonly #scene: Scene;
  readonly #pairs: KeptPairs;
  readonly #rehearse: Rehearsal | undefined;

  constructor(scene: Scene, pairs: KeptPairs, rehearse: Rehearsal | undefined) {
    this.#scene = scene;
    this.#pairs = pairs;
    this.#rehearse = rehearse;
  }

  /** `request`: a move with the ids it moves, or an add */
  offer(
    request: AddRequest | MoveRequest,
    hint: Anchor,
    skeleton: OpSkeleton | undefined,
  ): OpSkeleton | undefined {
    const rehearse = this.#rehearse;
    if (rehearse === undefined) return undefined;
    let before: ReadonlyMap<string, InteractionEnds> | undefined;
    const tryOn = (fork: Scene, other: Anchor): void => {
      before ??= this.#pairs.ends();
      rehearse.place(fork, { requests: [{ ...request, hint: other }], before, areAlone: true });
    };
    const search = new SideSearch(this.#scene, tryOn, (offer) => rehearse.helps(offer));
    return search.first({
      op: request.op,
      hint,
      skeleton,
      moving: request.kind === "move" ? request.ids : [request.id],
    });
  }
}

/** for a request whose element would come between two teams: tried with the whole batch, from its start */
export class OtherSidesInBatch {
  readonly #requests: readonly PlaceRequest[];
  readonly #before: ReadonlyMap<string, InteractionEnds>;
  /** the scene as the pass found it, and the copy to try in; undefined in a copy */
  readonly #start: { readonly scene: Scene; readonly rehearse: Rehearsal } | undefined;

  constructor(
    scene: Scene,
    requests: readonly PlaceRequest[],
    before: ReadonlyMap<string, InteractionEnds>,
    rehearse: Rehearsal | undefined,
  ) {
    this.#requests = requests;
    this.#before = before;
    this.#start = rehearse && { scene: scene.fork(), rehearse };
  }

  /** `request`: as the pass ran it, where a move of one element the batch added runs as an add of it */
  offer(
    request: AddRequest | MoveRequest,
    skeleton: OpSkeleton | undefined,
    moving: readonly string[],
  ): OpSkeleton | undefined {
    const { hint, op } = request;
    const asked = this.#requests.find(
      (r): r is AddRequest | MoveRequest => r.op === op && r.kind !== "connect",
    );
    if (this.#start === undefined || hint === undefined || op === undefined || asked === undefined)
      return undefined;
    const { scene, rehearse } = this.#start;
    const tryOn = (fork: Scene, other: Anchor): void => {
      const requests = this.#requests.map((r) => (r === asked ? { ...asked, hint: other } : r));
      rehearse.place(fork, { requests, before: this.#before });
    };
    const search = new SideSearch(scene, tryOn, (offer) => rehearse.helps(offer));
    return search.first({ op, hint, skeleton, moving });
  }
}
