/**
 * The rules a connect keeps for an x-as-a-service, held for the other ops that could
 * break them on an interaction the topology had: its provider sits below the team it
 * serves, and no platform above it. One the batch connected is the placement pass's
 * to check, and one on no pair has none to break.
 */
import { cut } from "@miragon/modeler-operations";

import { TeamArrangement } from "./arrangement.js";
import type { BatchOp } from "./batch-op.js";
import type { Connections } from "./connections.js";
import type { Pair } from "./ends.js";
import { MODELER } from "./modeler.js";
import type { TopologyDraft } from "./topology-draft.js";

export class ServiceRules {
  readonly #draft: TopologyDraft;
  readonly #connections: Connections;

  constructor(draft: TopologyDraft, connections: Connections) {
    this.#draft = draft;
    this.#connections = connections;
  }

  /**
   * The provider and its lane where a `set` to x-as-a-service connects the two anew in lanes, as a
   * remove and a connect would. A team that stands beside the lane goes under the end of that,
   * where it works with no other; a platform that does not stand below its lane serves it in a stack
   */
  anew(id: string): Pair | undefined {
    if (this.#draft.began !== "lanes") return undefined;
    const { between, arrangement } = this.#connections.before.get(id) ?? {};
    if (between === undefined) return undefined;
    const pair: Pair = this.#isLane(between[0]) ? [between[1], between[0]] : between;
    const [team, lane] = pair;
    const type = this.#draft.typeOf(team);
    const isBelow = arrangement === "stacked" && between[0] === lane;
    if (this.#isLane(lane) && type === "platform") return isBelow ? undefined : pair;
    if (arrangement !== "side-by-side") return undefined;
    const isAside = type === "enabling" || type === "complicated-subsystem";
    if (!this.#isLane(lane) || !isAside) return undefined;
    return this.#connections.on(team).length === 1 ? pair : undefined;
  }

  /**
   * The team under the end of a lane and that lane, where a `set` has them work together otherwise:
   * it goes beside the lane, but where others stand on both sides of that
   */
  aside(id: string): Pair | undefined {
    const { between, arrangement } = this.#connections.before.get(id) ?? {};
    if (this.#draft.began !== "lanes" || between === undefined || arrangement !== "stacked")
      return undefined;
    const [lane, team] = between;
    if (!this.#isLane(lane) || TeamArrangement.isRow(this.#draft.typeOf(team))) return undefined;
    // one that was a platform or a lane stands under all of it, and stays there
    const [on, under] = between.map((end) => this.#draft.elements.get(end)!.shape.position.x);
    if (under! <= on!) return undefined;
    const beside = this.#connections.on(lane).flatMap((other) => {
      const ends = this.#connections.before.get(other);
      return ends?.arrangement === "side-by-side" ? [ends.between![0] === lane] : [];
    });
    return new Set(beside).size < 2 ? [team, lane] : undefined;
  }

  /** the platform and the lane right over it that an interaction the topology had connects as no service, in lanes */
  overPlatform(id: string): Pair | undefined {
    const { between, arrangement, provider } = this.#connections.before.get(id) ?? {};
    if (this.#draft.began !== "lanes" || arrangement !== "stacked") return undefined;
    // what a batch only sets back serves whom it served
    if (provider !== undefined) return undefined;
    const [lane, platform] = between!;
    const isServed = this.#isLane(lane) && this.#draft.typeOf(platform) === "platform";
    return isServed ? [platform, lane] : undefined;
  }

  #isLane(id: string): boolean {
    return this.#draft.typeOf(id) === "stream-aligned";
  }

  /** refuses a `set` that makes an interaction an x-as-a-service it cannot be where it sits */
  checkInteraction(id: string, op: BatchOp): void {
    if (this.#draft.fresh.has(id)) return;
    const { between, arrangement } = this.#connections.before.get(id) ?? {};
    if (between === undefined) return;
    const [upper, lower] = between;
    const ids = [id, upper, lower];
    // in lanes a batch can move what a person can, which nothing offers here
    const areLanes = this.#draft.began === "lanes";
    const out = "leave this set out";
    if (arrangement !== "stacked") {
      const what =
        `${cut(id)} sits between ${cut(upper)} and ${cut(lower)} side by side, and an x-as-a-service ` +
        "needs its provider below the team it serves; " +
        (areLanes ? out : `a person moves one of them in ${MODELER}`);
      throw op.refusal("not-facing", what, "model", { ids });
    }
    if (this.#draft.typeOf(upper) === "platform") {
      const what =
        `the platform ${cut(upper)} sits above ${cut(lower)}, so ${cut(id)} as an x-as-a-service would ` +
        `read as ${cut(lower)} providing to a platform; a platform provides from below the team it serves` +
        (areLanes ? `; ${out}` : `, so a person moves the two in ${MODELER}`);
      throw op.refusal("direction", what, "model", { ids });
    }
  }

  /** refuses a `retype` to a platform of a team that another one provides to from below: the picture would read upside down */
  checkPlatform(team: string, op: BatchOp): void {
    const services = [...this.#connections.before]
      .filter(([, { between, arrangement }]) => arrangement === "stacked" && between?.[0] === team)
      .map(([id]) => id)
      .filter((id) => this.#isService(id));
    const [id] = services.sort();
    if (id === undefined) return;
    const lower = this.#connections.before.get(id)!.between![1];
    const byHand = this.#draft.began === "lanes" ? "" : `a person moves the two in ${MODELER}, or `;
    const what =
      `${cut(team)} sits above ${cut(lower)}, which provides to it as an x-as-a-service (${cut(id)}); a platform ` +
      `provides from below the team it serves, so ${byHand}set ${cut(id)} to ` +
      "another mode first";
    throw op.refusal("direction", what, "model", { ids: [team, lower, id] });
  }

  #isService(id: string): boolean {
    const element = this.#draft.elements.get(id);
    return element?.kind === "interaction" && element.shape.mode === "x-as-a-service";
  }
}
