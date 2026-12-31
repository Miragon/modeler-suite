/** Which teams a team has an interaction with, and on which side of it each stands. */
import type { PairEnds } from "./ends.js";

/** where a team stands from the other's view */
export type Side = "left" | "right" | "above" | "below";

interface Tie {
  readonly team: string;
  readonly side: Side;
}

export class Ties {
  readonly #byTeam = new Map<string, Tie[]>();

  constructor(before: Pick<PairEnds, "byId">) {
    for (const { between, arrangement } of before.byId.values()) {
      if (between === undefined) continue;
      const [first, second] = between;
      const isStacked = arrangement === "stacked";
      this.#add(first, { team: second, side: isStacked ? "below" : "right" });
      this.#add(second, { team: first, side: isStacked ? "above" : "left" });
    }
  }

  /** the teams that `id` has an interaction with */
  all(id: string): string[] {
    return (this.#byTeam.get(id) ?? []).map((t) => t.team);
  }

  /** the teams on one side of `id` that it has an interaction with, each once */
  of(id: string, side: Side): string[] {
    const teams = (this.#byTeam.get(id) ?? []).flatMap((t) => (t.side === side ? [t.team] : []));
    return [...new Set(teams)];
  }

  #add(id: string, tie: Tie): void {
    const ties = this.#byTeam.get(id) ?? [];
    ties.push(tie);
    this.#byTeam.set(id, ties);
  }
}
