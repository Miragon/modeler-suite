/**
 * The order a redraw puts the stream-aligned teams in, so that the pairs face each
 * other: a team an enabling team works with first, one with a complicated-subsystem
 * team last, the others as they stand along the arrangement. Lanes: lane-order.ts.
 */
import type { TeamNode, TeamType, TtDocument } from "@miragon/team-topologies-schema-model";

import type { TeamArrangement } from "./arrangement.js";
import type { PairEnds } from "./ends.js";

export class StreamOrder {
  readonly #arrangement: TeamArrangement;
  /** the types of the teams each team has an interaction with, by its id */
  readonly #partners = new Map<string, Set<TeamType>>();

  constructor(doc: TtDocument, before: PairEnds, arrangement: TeamArrangement) {
    this.#arrangement = arrangement;
    const typeOf = new Map(doc.nodes.map((t) => [t.id, t.type]));
    for (const { between } of before.byId.values()) {
      if (between === undefined) continue;
      const [a, b] = between;
      this.#partnersOf(a).add(typeOf.get(b)!);
      this.#partnersOf(b).add(typeOf.get(a)!);
    }
  }

  compare(a: TeamNode, b: TeamNode): number {
    return this.#rank(a) - this.#rank(b) || this.#arrangement.compare(a, b);
  }

  #rank(t: TeamNode): number {
    const partners = this.#partners.get(t.id);
    if (partners?.has("enabling")) return 0;
    return partners?.has("complicated-subsystem") ? 2 : 1;
  }

  #partnersOf(id: string): Set<TeamType> {
    const partners = this.#partners.get(id) ?? new Set<TeamType>();
    this.#partners.set(id, partners);
    return partners;
  }
}
