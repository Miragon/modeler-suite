/**
 * The teams that a batch removed, and those that it gave another place (teams-anew.ts). Without them
 * every other interaction has to connect the teams it connected: one that overlapped such a team as a
 * third, or lay in a gap it closed, would connect a pair it did not.
 */
import type { InteractionEnds } from "@miragon/team-topologies-schema-model/interactions";
import { cut } from "@miragon/modeler-operations";

import type { BatchOp } from "./batch-op.js";
import type { Connections } from "./connections.js";
import { PairEnds } from "./ends.js";
import { MODELER } from "./modeler.js";
import type { TopologyDraft } from "./topology-draft.js";

export class RemovedTeams {
  /** each with the op that did that */
  readonly #teams = new Map<string, BatchOp>();

  add(team: string, op: BatchOp): void {
    this.#teams.set(team, op);
  }

  /** the op that took a team away */
  opOf(team: string): BatchOp {
    return this.#teams.get(team)!;
  }

  /** refuses the first interaction by id that would connect other teams, on the remove of the team that held it */
  check(draft: TopologyDraft, connections: Connections): void {
    if (this.#teams.size === 0) return;
    const { leaving } = draft;
    const now = new PairEnds(draft.doc, new Set([...draft.unplaced, ...leaving])).byId;
    const [id] = [...connections.before]
      .filter(([, { between }]) => !between?.some((team) => leaving.has(team)))
      .filter(([id, was]) => !PairEnds.same(was, now.get(id)))
      .map(([id]) => id)
      .sort();
    if (id !== undefined) this.#refuse(connections.before.get(id)!, id, now.get(id));
  }

  #refuse(was: InteractionEnds, id: string, is: InteractionEnds | undefined): never {
    const held = was.overlaps.find((team) => this.#teams.has(team));
    const team = held ?? [...this.#teams.keys()].at(-1)!;
    const would = is?.between
      ? `connect ${cut(is.between[0])} and ${cut(is.between[1])}`
      : "connect no pair of teams";
    const had = was.between
      ? `, not ${cut(was.between[0])} and ${cut(was.between[1])}`
      : ", which it did not connect";
    const what =
      `without ${cut(team)}, ${cut(id)} would ${would}${had}; remove ${cut(id)} too, or a person places it in ` +
      MODELER;
    throw this.opOf(team).refusal("pair-broken", what, "model", {
      ids: [id, team, ...(is?.between ?? [])],
    });
  }
}
