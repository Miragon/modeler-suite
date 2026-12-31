/**
 * A pair of teams an interaction connects already: no second one goes between them
 * (`pair-exists`). The refusal offers to `set` the one there to the mode that was
 * asked for, where it can become that the way it sits, by the rules a connect keeps.
 */
import { facing } from "@miragon/team-topologies-schema-model/interactions";
import { cut, type EngineRefusal, whole } from "@miragon/modeler-operations";
import type { InteractionMode } from "@miragon/team-topologies-schema-model";

import type { Pair } from "./ends.js";
import type { Connection, KeptPairs } from "./kept-pairs.js";
import { MODELER } from "./modeler.js";
import type { Rehearsal } from "./rehearsal.js";
import { type ConnectRequest, type OpSkeleton, RequestRefusals } from "./requests.js";
import type { Scene } from "./scene.js";

export class TakenPair {
  readonly #scene: Scene;
  readonly #pairs: KeptPairs;
  readonly #there: Connection;
  readonly #rehearse: Rehearsal | undefined;

  constructor(scene: Scene, pairs: KeptPairs, there: Connection, rehearse: Rehearsal | undefined) {
    this.#scene = scene;
    this.#pairs = pairs;
    this.#there = there;
    this.#rehearse = rehearse;
  }

  /** `mode`: what `request` would connect the pair as */
  refusal(request: ConnectRequest, mode: InteractionMode): EngineRefusal {
    const { id, pair } = this.#there;
    const current = this.#scene.interaction(id)!.mode;
    if (this.#scene.areLanes && current === "x-as-a-service" && current !== mode)
      return this.#serves(request);
    const cannot = mode === "x-as-a-service" ? this.#cannotServe(request.ends) : undefined;
    const set: OpSkeleton = { op: "set", id, set: { mode } };
    const isOffered =
      (cannot === undefined || this.#goesUnder(request.ends)) && current !== mode && whole(id);
    const helps = isOffered && this.#rehearse?.helps({ send: set, op: request.op }) !== false;
    const send = helps ? set : undefined;
    let way = isOffered
      ? "; two teams have one interaction, and with its mode set instead the batch is refused too; leave this connect out"
      : "";
    if (send) way = `; send instead ${JSON.stringify(send)}`;
    else if (cannot !== undefined) {
      const instead = this.#scene.areLanes
        ? "leave this connect out"
        : `a person moves one of them in ${MODELER}`;
      way = `; it cannot become an x-as-a-service${cannot}; ${instead}`;
    } else if (current === mode) way = `; it is ${this.#already(mode)} already`;
    const what = `${cut(id)} already connects ${cut(pair[0])} and ${cut(pair[1])}${way}`;
    return new RequestRefusals(request).refusal("pair-exists", what, "model", {
      ids: [id, ...pair],
      send,
    });
  }

  /** in lanes no refusal offers to end a service, and with it that of a platform to the lanes above */
  #serves(request: ConnectRequest): EngineRefusal {
    const { id, pair } = this.#there;
    const [upper, lower] = pair.map((team) => cut(team));
    // the triangle of a stack sits on its lowest lane, and that may be one that the batch adds
    const how = this.#areStacked
      ? `${upper} stands over ${lower}, which serves it through ${cut(id)}`
      : `${cut(id)} already connects ${upper} and ${lower} as an x-as-a-service`;
    const what = `${how}; two teams have one interaction, and another mode would end the service`;
    return new RequestRefusals(request).refusal("pair-exists", what, "model", {
      ids: [id, ...pair],
    });
  }

  #already(mode: InteractionMode): string {
    return mode === "x-as-a-service" ? `an x-as-a-service from ${cut(this.#there.pair[1])}` : mode;
  }

  /** in lanes a `set` may put a team that is to serve the lane it stands beside under the end of that */
  #goesUnder([, consumer]: Pair): boolean {
    const isLane = this.#scene.team(consumer)?.type === "stream-aligned";
    return isLane && this.#scene.areLanes && !this.#areStacked;
  }

  get #areStacked(): boolean {
    const [upper, lower] = this.#there.pair;
    const face = facing(this.#scene.box(upper), this.#scene.box(lower));
    const at = face?.arrangement ?? this.#pairs.before.get(this.#there.id)?.arrangement;
    return at === "stacked";
  }

  /** why it cannot become an x-as-a-service of `ends`, the provider first; undefined where it can */
  #cannotServe([provider, consumer]: Pair): string | undefined {
    const [upper, lower] = this.#there.pair;
    if (!this.#areStacked) {
      return `: ${cut(upper)} and ${cut(lower)} sit side by side, and an x-as-a-service needs its provider below the team it serves`;
    }
    if (this.#scene.team(upper)?.type === "platform") {
      return `: the platform ${cut(upper)} sits above ${cut(lower)}, and a platform provides from below the team it serves`;
    }
    if (provider !== lower) {
      return ` from ${cut(provider)} to ${cut(consumer)}: ${cut(upper)} sits above ${cut(lower)}, and the provider sits below the team it serves`;
    }
    return undefined;
  }
}
