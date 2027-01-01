/** What the ops of a batch leave to the placement pass, in their order, and to the flows of change after it. */
import { cut } from "@miragon/modeler-operations";

import type { BatchOp } from "./batch-op.js";
import type { Connections } from "./connections.js";
import type { Pair } from "./ends.js";
import type { FlowSpans } from "./flow-spans.js";
import type { OfferedBatches } from "./offered-batches.js";
import { Placement } from "./place.js";
import type { AddRequest, Anchor, MoveRequest, PlaceRequest } from "./requests.js";
import type { TopologyDraft } from "./topology-draft.js";

export class PlacementRequests {
  #requests: PlaceRequest[] = [];
  readonly #flows: FlowSpans;

  /** `flows`: of the topology before the batch */
  constructor(flows: FlowSpans) {
    this.#flows = flows;
  }

  add(request: PlaceRequest): void {
    this.#requests.push(request);
  }

  /** a request for what the topology had: an op before it may place something next to that */
  addFirst(request: PlaceRequest): void {
    this.#requests.unshift(request);
  }

  /** in the ops' order */
  get all(): readonly PlaceRequest[] {
    return this.#requests;
  }

  /** an element is gone, and all they ask of it: the batch may give its id to another one */
  end(id: string): void {
    this.#requests = this.#requests.flatMap((r): PlaceRequest[] => {
      if (r.kind !== "move") return r.id === id ? [] : [r];
      const ids = r.ids.filter((moved) => moved !== id);
      return ids.length > 0 ? [{ ...r, ids }] : [];
    });
  }

  /** of the moves of a lane the last one says where it stands */
  keepLastMoves(isLane: (id: string) => boolean): void {
    const moved = new Set<string>();
    const kept = this.#requests.toReversed().flatMap((r): PlaceRequest[] => {
      if (r.kind !== "move") return [r];
      const ids = r.ids.filter((id) => !moved.has(id));
      for (const id of ids) if (isLane(id)) moved.add(id);
      return ids.length > 0 ? [{ ...r, ids }] : [];
    });
    this.#requests = kept.reverse();
  }

  /** takes those off that are done */
  drop(isDone: (request: PlaceRequest) => boolean): void {
    this.#requests = this.#requests.filter((r) => !isDone(r));
  }

  /** the interaction of a connect goes on other teams than the op named */
  reseat(interaction: string, ends: Pair): void {
    this.#requests = this.#requests.map((r) =>
      r.kind === "connect" && r.id === interaction ? { ...r, ends } : r,
    );
  }

  /** another element stands for one that a move or a hint names */
  standIn(id: string, other: string): void {
    const named = (one: string): string => (one === id ? other : one);
    this.#requests = this.#requests.map((r) => {
      if (r.kind === "connect" || r.hint === undefined) return r;
      const hint = { ...r.hint, anchor: named(r.hint.anchor) };
      return r.kind === "add" ? { ...r, hint } : { ...r, hint, ids: r.ids.map(named) };
    });
  }

  /** the other place of each that goes above or below an element; `instead`: undefined where it stays what the op names */
  rehint(id: string, instead: (r: AddRequest | MoveRequest) => Anchor | undefined): void {
    this.#requests = this.#requests.map((r) => {
      if (r.kind === "connect" || r.hint?.anchor !== id) return r;
      const isStacked = r.hint.side === "above" || r.hint.side === "below";
      const hint = isStacked ? instead(r) : undefined;
      return hint === undefined ? r : { ...r, hint };
    });
  }

  /** refuses the remove of what an earlier op places something next to */
  checkNeighbours(gone: readonly string[], remove: BatchOp): void {
    const requests = this.#byNeighbour();
    for (const id of gone) {
      const request = requests.get(id);
      if (request === undefined) continue;
      const what =
        `op ${request.op} (${request.kind}) places next to ${cut(id)}; name another neighbour there, or remove ` +
        `${cut(id)} in an op before it`;
      throw remove.usage(what, [id]);
    }
  }

  /** the first request that places next to each element, by that element */
  #byNeighbour(): ReadonlyMap<string, AddRequest | MoveRequest> {
    const byNeighbour = new Map<string, AddRequest | MoveRequest>();
    for (const r of this.#requests) {
      if (r.kind === "connect" || r.hint === undefined || byNeighbour.has(r.hint.anchor)) continue;
      byNeighbour.set(r.hint.anchor, r);
    }
    return byNeighbour;
  }

  /** places what they name, and what else the batch added, then the arrows, also after a retype alone; answers the format lines; `offered`: the batches a refusal may offer */
  run(draft: TopologyDraft, connections: Connections, offered?: OfferedBatches): string[] {
    const requests = this.#requests;
    const { doc, fresh, unplaced } = draft;
    const isStill = requests.length === 0 && unplaced.size === 0;
    const placed = isStill ? [] : new Placement(draft, connections.before).run(requests, offered);
    return [...placed, ...this.#flows.run(doc, requests, fresh)];
  }
}
