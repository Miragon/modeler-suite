import type { Point } from "@miragon/board-schema-model";

/**
 * What the board's gestures remember from one event to the next, for one board: the note that is
 * to open in its editor, where the last node without a place of its own went, and which groups
 * would take the node that is being dragged.
 */
export class GestureState {
  // ── a text note that opens in its editor the moment it is added ──────────────

  #editOnMount: string | null = null;

  /** the toolbar's "Text": the new note is to be typed into at once */
  requestEdit(nodeId: string): void {
    this.#editOnMount = nodeId;
  }

  /** a text node asks once, when it mounts */
  takeEditRequest(nodeId: string): boolean {
    if (this.#editOnMount !== nodeId) return false;
    this.#editOnMount = null;
    return true;
  }

  // ── the board's centre ───────────────────────────────────────────────────────

  #lastPlace: { x: number; y: number; count: number } | null = null;

  /**
   * The middle of what the board shows, in board coordinates: where a new node goes that has no
   * place of its own (the toolbar, a paste). A second one added from the same view lands a step
   * down and to the right, so it does not hide the first.
   */
  nextPlace(
    flow: { screenToFlowPosition(point: Point): Point },
    host: HTMLElement | null | undefined,
  ): Point {
    const rect = host?.getBoundingClientRect();
    const middle = flow.screenToFlowPosition(
      rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: 0, y: 0 },
    );
    const lastPlace = this.#lastPlace;
    const again =
      lastPlace !== null &&
      Math.abs(lastPlace.x - middle.x) < 1 &&
      Math.abs(lastPlace.y - middle.y) < 1;
    const place = { ...middle, count: again && lastPlace ? lastPlace.count + 1 : 0 };
    this.#lastPlace = place;
    const step = (place.count % 8) * 28;
    return { x: middle.x + step, y: middle.y + step };
  }

  // ── which groups would take the node that is being dragged ───────────────────

  #receiving: ReadonlySet<string> = new Set();
  readonly #receivingListeners = new Set<() => void>();

  readonly subscribeReceiving = (listener: () => void): (() => void) => {
    this.#receivingListeners.add(listener);
    return () => void this.#receivingListeners.delete(listener);
  };

  setReceiving(next: ReadonlySet<string>): void {
    const receiving = this.#receiving;
    if (next.size === receiving.size && [...next].every((id) => receiving.has(id))) return;
    this.#receiving = next;
    for (const listener of [...this.#receivingListeners]) listener();
  }

  /** true while a node is dragged that would join the group `id` if it were dropped now */
  isReceiving(id: string): boolean {
    return this.#receiving.has(id);
  }
}
