/** What a connect with a lane offers that has no room at its sides: the team above or below it, one after the other. */
import type { OfferedBatches } from "./offered-batches.js";
import type { ConnectRequest, OpSkeleton } from "./requests.js";

export class UprightOffer {
  readonly #offered: OfferedBatches | undefined;

  /** `offered`: the batches a refusal may offer */
  constructor(offered: OfferedBatches | undefined) {
    this.#offered = offered;
  }

  /** the move of the team to send before the connect, if the batch passes with one */
  of(team: string, lane: string, { op }: ConnectRequest): OpSkeleton | undefined {
    for (const side of ["above", "below"]) {
      const send = { op: "move", ids: [team], [side]: lane };
      if (this.#offered?.has({ send, op, isFirst: true })) return send;
    }
    return undefined;
  }
}
