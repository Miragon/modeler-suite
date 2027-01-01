type Listener = () => void;

/** Where the changes come from: egon-core's client. */
interface ContentSource {
  onContentChanged(listener: Listener): () => void;
}

/**
 * The story's content changes as the host hears of them. egon-core tells every icon it adds,
 * removes or moves by itself; edits that belong together reach the host as one change here, so one
 * Apply is one undo step of a host that keeps its history by text.
 */
export class ContentChanges {
  readonly #source: ContentSource;
  /** One per listener, as egon-core calls a listener that was added twice only once. */
  readonly #deliveries = new WeakMap<Listener, Listener>();
  readonly #waiting = new Set<Listener>();
  #collecting = false;

  constructor(source: ContentSource) {
    this.#source = source;
  }

  subscribe(listener: Listener): () => void {
    const deliver = this.#deliveryTo(listener);
    const unsubscribe = this.#source.onContentChanged(deliver);
    return () => {
      this.#waiting.delete(deliver);
      unsubscribe();
    };
  }

  /** Runs `edit`, whose changes the listeners hear of once, after it, if it changed anything. */
  asOne(edit: () => void): void {
    this.#collecting = true;
    try {
      edit();
    } finally {
      this.#collecting = false;
      this.#deliverWaiting();
    }
  }

  /** For the end of the client: a listener that ended it must not wake the others. */
  stop(): void {
    this.#waiting.clear();
  }

  #deliverWaiting(): void {
    for (const deliver of this.#waiting) {
      this.#waiting.delete(deliver);
      try {
        deliver();
      } catch (error) {
        reportError(error);
      }
    }
  }

  #deliveryTo(listener: Listener): Listener {
    const known = this.#deliveries.get(listener);
    if (known) return known;
    const deliver = (): void => {
      if (this.#collecting) this.#waiting.add(deliver);
      else listener();
    };
    this.#deliveries.set(listener, deliver);
    return deliver;
  }
}
