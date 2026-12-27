import type EventBus from "diagram-js/lib/core/EventBus.js";

/**
 * A host's selection listeners (`elements.onSelection`). The code that calls them goes on with the
 * canvas once they have returned, also when it is the host's own call: `reveal` scrolls to what it
 * selected, and an import draws after the clear that emptied the selection. A `destroy()` from one
 * of them waits for that code (`delivering`).
 */
export class SelectionListeners {
  readonly #eventBus: EventBus;
  readonly #isDestroyed: () => boolean;
  #deliveries = 0;

  constructor(eventBus: EventBus, isDestroyed: () => boolean) {
    this.#eventBus = eventBus;
    this.#isDestroyed = isDestroyed;
  }

  /** Whether a listener runs right now. */
  delivering(): boolean {
    return this.#deliveries > 0;
  }

  /** Calls `callback` with the new selection on every change; the result unsubscribes. */
  subscribe(callback: (selected: unknown[]) => void): () => void {
    // The teardown cancels a running drag, which brings back the selection from before it.
    // diagram-js's event bus still calls a listener that an earlier one unsubscribed during the
    // same delivery after unsubscribing itself.
    let subscribed = true;
    const listener = (event: unknown) => {
      if (this.#isDestroyed() || !subscribed) return;
      this.#deliveries += 1;
      try {
        callback((event as { newSelection?: unknown[] }).newSelection ?? []);
      } finally {
        this.#deliveries -= 1;
      }
    };
    this.#eventBus.on("selection.changed", listener);
    return () => {
      subscribed = false;
      this.#eventBus.off("selection.changed", listener);
    };
  }
}
