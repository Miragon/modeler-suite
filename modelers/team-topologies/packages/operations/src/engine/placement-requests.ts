/** What the ops of a batch leave to the placement pass, in their order, and to the flows of change after it. */
import type { Connections } from "./connections.js";
import type { FlowSpans } from "./flow-spans.js";
import { Placement } from "./place.js";
import type { AddRequest, MoveRequest, PlaceRequest } from "./requests.js";
import type { TopologyDraft } from "./topology-draft.js";

export class PlacementRequests {
  readonly #requests: PlaceRequest[] = [];
  readonly #flows: FlowSpans;

  /** `flows`: of the topology before the batch */
  constructor(flows: FlowSpans) {
    this.#flows = flows;
  }

  add(request: PlaceRequest): void {
    this.#requests.push(request);
  }

  /** the first request that places next to each element, by that element */
  byNeighbour(): ReadonlyMap<string, AddRequest | MoveRequest> {
    const byNeighbour = new Map<string, AddRequest | MoveRequest>();
    for (const r of this.#requests) {
      if (r.kind === "connect" || r.hint === undefined || byNeighbour.has(r.hint.anchor)) continue;
      byNeighbour.set(r.hint.anchor, r);
    }
    return byNeighbour;
  }

  /** places what the batch still holds of them, and what it added, then the arrows, also after a retype alone; answers the format lines */
  run(draft: TopologyDraft, connections: Connections): string[] {
    const requests = this.#requests.flatMap((r) => PlacementRequests.#stillIn(draft, r));
    const { doc, fresh, began } = draft;
    const isStill = requests.length === 0 && fresh.size === 0;
    const placed = isStill
      ? []
      : new Placement(doc, fresh, connections.before, began).run(requests);
    return [...placed, ...this.#flows.run(doc, requests, fresh)];
  }

  static #stillIn({ elements }: TopologyDraft, request: PlaceRequest): PlaceRequest[] {
    if (request.kind !== "move") return elements.has(request.id) ? [request] : [];
    const ids = request.ids.filter((id) => elements.has(id));
    return ids.length > 0 ? [{ ...request, ids }] : [];
  }
}
