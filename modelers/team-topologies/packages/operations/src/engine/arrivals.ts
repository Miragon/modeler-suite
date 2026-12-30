/**
 * Gives a new element its place: next to the neighbour its hint names, else by its
 * kind. A place that is taken is swept on from, past what is in the way; a next
 * column or lane pushes instead (next-stream.ts). An element keeps the schema
 * model's default size.
 */
import { cut, type Side, SIDE_WORDS } from "@miragon/modeler-operations";

import { TeamArrangement } from "./arrangement.js";
import { DefaultPlaces, type Place } from "./default-places.js";
import type { TeamNode } from "./draft.js";
import { NeighbourSlots } from "./neighbour-slots.js";
import { NextStream } from "./next-stream.js";
import type { OtherSides } from "./other-sides.js";
import type { PassLog } from "./pass-log.js";
import type { Pushes } from "./push.js";
import { type AddRequest, type Anchor, type OpSkeleton, RequestRefusals } from "./requests.js";
import type { Scene } from "./scene.js";
import type { Direction } from "./sweep.js";

const TOWARD: Readonly<Record<Side, Direction>> = {
  rightOf: "right",
  leftOf: "left",
  below: "down",
  above: "up",
};

export class Arrivals {
  readonly #scene: Scene;
  readonly #log: PassLog;
  readonly #otherSides: OtherSides;
  readonly #defaults: DefaultPlaces;
  readonly #slots: NeighbourSlots;
  readonly #nextStream: NextStream;

  constructor(scene: Scene, log: PassLog, pushes: Pushes, otherSides: OtherSides) {
    this.#scene = scene;
    this.#log = log;
    this.#otherSides = otherSides;
    this.#defaults = new DefaultPlaces(scene);
    this.#slots = new NeighbourSlots(scene);
    this.#nextStream = new NextStream(scene, log, pushes);
  }

  /** next to a neighbour that has its place */
  beside(request: AddRequest, hint: Anchor): void {
    const { rect: start, gap } = this.#slots.of(
      [request.id],
      this.#scene.box(request.id).size,
      hint,
    );
    const where = `${SIDE_WORDS[hint.side]} ${cut(hint.anchor)}`;
    this.#sweep(
      request,
      { start, direction: TOWARD[hint.side], gap, where, further: "further along" },
      () => this.#otherSides.offer(request, hint, request.skeleton),
    );
  }

  /** a team by its type, a flow above the teams, a note next to its target */
  byKind(request: AddRequest): void {
    const team = this.#scene.team(request.id);
    if (team !== undefined) this.#team(team, request);
    else if (this.#scene.kindOf(request.id) === "flow")
      this.#sweep(request, this.#defaults.flow(request.id));
    else
      this.#sweep(
        request,
        this.#defaults.note(request.id, this.#scene.annotation(request.id)?.attachedTo),
      );
  }

  #team(team: TeamNode, request: AddRequest): void {
    if (team.type === "stream-aligned") {
      const arrangement = TeamArrangement.of(this.#scene.teams());
      const last = arrangement.members.at(-1);
      if (last !== undefined) return this.#nextStream.place(team, arrangement, last, request);
    }
    this.#sweep(request, this.#defaults.team(team));
  }

  /** `instead`: the op to send instead, asked for only where the sweep finds no slot */
  #sweep(request: AddRequest, place: Place, instead?: () => OpSkeleton | undefined): void {
    const { start, direction, gap, where, detail = "", further } = place;
    const { id } = request;
    const slot = this.#scene.freeSlot(start, direction, gap);
    if (slot === undefined) throw new RequestRefusals(request).noFreeSlot(id, where, instead?.());
    this.#scene.put(id, slot.rect);
    const swept = slot.swept ? `, ${further} where it was free` : "";
    this.#log.did(id, `placed ${cut(id)} ${where}${detail}${swept}`, request);
  }
}
