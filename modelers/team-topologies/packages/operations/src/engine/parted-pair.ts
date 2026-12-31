/** An interaction that an op, or the whole batch, would leave on other teams than those it connected. */
import { cut, type EngineRefusal } from "@miragon/modeler-operations";

import type { Pair } from "./ends.js";
import { MODELER } from "./modeler.js";
import { type PlaceRequest, RequestRefusals } from "./requests.js";
import type { Scene } from "./scene.js";

export class PartedPair {
  readonly #interaction: string;
  /** the teams it connects, undefined where it connects no pair */
  readonly #pair: Pair | undefined;
  /** the teams it would connect, where they are known */
  readonly #now: Pair | undefined;

  constructor(interaction: string, pair: Pair | undefined, now?: Pair) {
    this.#interaction = interaction;
    this.#pair = pair;
    this.#now = now;
  }

  /**
   * `pair-broken`: `what` the change is, a move or a widening. Moving the pair
   * together is a way out only where that takes neither team out of one drawn
   * around it, and in lanes often parts another pair. A connect that would widen a platform
   * in lanes goes without: the interaction may be the service of another one.
   */
  refusal(scene: Scene, request: PlaceRequest | undefined, what: string): EngineRefusal {
    const isInLanes = scene.areLanes && request?.kind === "connect";
    const instead = isInLanes ? `leave this ${request.verb ?? "connect"} out` : undefined;
    const message = `${what} would ${this.#pair ? this.#parting(scene, this.#pair, instead) : this.#connecting()}`;
    const ids = [this.#interaction, ...(this.#pair ?? this.#now ?? [])];
    return new RequestRefusals(request).refusal("pair-broken", message, "model", { ids });
  }

  #parting(scene: Scene, pair: Pair, instead: string | undefined): string {
    const i = cut(this.#interaction);
    const teams = `${cut(pair[0])} and ${cut(pair[1])}`;
    const isAlone =
      scene.areLanes || pair.some((id) => scene.around(id).some((outer) => !pair.includes(outer)));
    const way = instead ?? `${isAlone ? "" : `move ${teams} together, or `}remove ${i} first`;
    return `part ${i} from ${teams}; ${way}`;
  }

  #connecting(): string {
    const i = cut(this.#interaction);
    const change = this.#now
      ? `connect ${i} to ${cut(this.#now[0])} and ${cut(this.#now[1])}, which it did not connect`
      : `change the teams ${i} sits on, and it connects no pair`;
    return `${change}; a person places it in ${MODELER}, or remove it first`;
  }
}
