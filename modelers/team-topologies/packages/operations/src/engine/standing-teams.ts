/** The teams of a topology where they stand, to seat its interactions on again. */
import {
  type InteractionEnds,
  partiesAmong,
} from "@miragon/team-topologies-schema-model/interactions";
import { cut } from "@miragon/modeler-operations";
import type { TeamNode } from "@miragon/team-topologies-schema-model";

import { Box } from "./box.js";
import { BoxIndex } from "./box-index.js";
import type { InteractionShape } from "./draft.js";
import type { Pair } from "./ends.js";
import { type Seat, Seats, type StandingTeam } from "./seat.js";

/** `line`: what a mode says of an interaction it seated, undefined where that sat on its seat already */
type Reseated =
  { readonly ok: true; readonly line: string | undefined } | Exclude<Seat, { readonly ok: true }>;

export class StandingTeams {
  readonly #boxes: ReadonlyMap<string, Box>;
  readonly #seats: Seats;

  constructor(teams: readonly TeamNode[]) {
    this.#boxes = new Map(teams.map((t) => [t.id, Box.of(t)]));
    const index = new BoxIndex<StandingTeam>();
    for (const [id, box] of this.#boxes) index.add(box, { id, box });
    // in the file's order, in which repair's note names the team in the way; the placement pass goes by id
    this.#seats = new Seats((rect) =>
      partiesAmong(index.all(rect).map((hit) => hit.value)).map((team) => team.id),
    );
  }

  /** seats `i` on the pair it connected, facing the way it did; where it has no seat there it stays, and why */
  reseat(i: InteractionShape, [a, b]: Pair, arrangement: InteractionEnds["arrangement"]): Reseated {
    const seat = this.#seats.on(this.#standing(a), this.#standing(b), i.size, arrangement);
    if (!seat.ok) return seat;
    const { x, y } = seat.box;
    if (x === i.position.x && y === i.position.y) return { ok: true, line: undefined };
    i.position = { x, y };
    return { ok: true, line: `re-seated ${cut(i.id)} on ${cut(a)} and ${cut(b)}` };
  }

  box(id: string): Box {
    return this.#boxes.get(id)!;
  }

  #standing(id: string): StandingTeam {
    return { id, box: this.box(id) };
  }
}
