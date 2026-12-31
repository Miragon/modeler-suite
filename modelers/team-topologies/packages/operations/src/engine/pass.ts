/**
 * One placement pass: every request in op order, what a request names that is new
 * too first, then what the batch added without a request, then the nets over the
 * bounds and the pairs. It changes the scene alone.
 */
import { Rectangle } from "@miragon/modeler-operations";

import { Adds } from "./adds.js";
import { Arrivals } from "./arrivals.js";
import { BOUND, OutOfBounds } from "./bounds.js";
import { BrokenPairs } from "./broken-pairs.js";
import { Connects } from "./connects.js";
import type { TtDocument } from "./draft.js";
import { DocumentElements } from "./elements.js";
import { KeptPairs } from "./kept-pairs.js";
import { Moves } from "./moves.js";
import { OtherSides, OtherSidesInBatch } from "./other-sides.js";
import { PairCheck } from "./pair-check.js";
import { PassLog } from "./pass-log.js";
import { Pushes } from "./push.js";
import type { PassWork, Rehearsal } from "./rehearsal.js";
import type { ConnectRequest, MoveRequest } from "./requests.js";
import type { Scene } from "./scene.js";

export class PlacementPass {
  /** the topology the scene was made of */
  readonly #doc: TtDocument;
  readonly #scene: Scene;
  readonly #rehearse: Rehearsal | undefined;

  /** `rehearse`: undefined in a copy, whose refusals offer nothing */
  constructor(doc: TtDocument, scene: Scene, rehearse?: Rehearsal) {
    this.#doc = doc;
    this.#scene = scene;
    this.#rehearse = rehearse;
  }

  /** the lines of what it did; throws the refusal of the first request it cannot place */
  run({ requests, before, areAlone = false }: PassWork): string[] {
    const scene = this.#scene;
    const log = new PassLog();
    const pairs = new KeptPairs(before);
    const inBatch = new OtherSidesInBatch(scene, requests, before, this.#rehearse);
    const otherSides = new OtherSides(scene, pairs, this.#rehearse);
    const adds = new Adds(
      scene,
      new Arrivals(scene, log, new Pushes(scene, pairs, log), otherSides),
      requests,
      (connect) => this.#connect(connect, adds, connects),
    );
    const moves = new Moves(scene, pairs, log, otherSides);
    const connects = new Connects(scene, pairs, log, { rehearse: this.#rehearse, requests });
    for (const request of requests) {
      if (request.kind === "add") adds.place(request);
      else if (request.kind === "move") this.#move(request, adds, moves);
      else this.#connect(request, adds, connects);
    }
    if (!areAlone) adds.placeRest();
    this.#checkBounds();
    const [first, ...others] = new PairCheck(this.#doc, scene, pairs).broken();
    if (first !== undefined)
      throw new BrokenPairs(scene, pairs, log, inBatch).refusal([first, ...others]);
    return log.lines;
  }

  #move(request: MoveRequest, adds: Adds, moves: Moves): void {
    const { op, hint } = request;
    const ids = [...new Set(request.ids)].filter((id) => this.#scene.has(id));
    const [id, ...others] = ids;
    const isAlone = id !== undefined && others.length === 0;
    if (isAlone && this.#scene.isUnplaced(id) && this.#scene.kindOf(id) !== "interaction") {
      // a move of what the batch added is where it goes, but an interaction goes on its teams
      adds.place({ kind: "add", id, op, hint, skeleton: { op: "move", ids } });
      return;
    }
    for (const needed of [...ids, hint.anchor]) adds.ensure(needed);
    moves.place({ ...request, ids });
  }

  #connect(request: ConnectRequest, adds: Adds, connects: Connects): void {
    const interaction = this.#scene.interaction(request.id);
    // another one stands in for it (stand-in.ts), or it has its place: then it was not added by the batch, so it is the operations' business, not the pass's
    if (interaction === undefined || !this.#scene.isUnplaced(request.id)) return;
    for (const team of request.ends) adds.ensure(team);
    connects.seat(request, interaction);
  }

  /** every slot and push stops short of the bounds, so this is a net */
  #checkBounds(): void {
    const { given } = this.#scene;
    for (const { shape } of new DocumentElements(this.#doc)) {
      const box = given.get(shape.id);
      if (box !== undefined && !new Rectangle(box).within(BOUND)) {
        throw new OutOfBounds(shape.id).after("the placement");
      }
    }
  }
}
