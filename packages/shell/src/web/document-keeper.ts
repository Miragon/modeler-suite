import type { WebDocumentChange, WebDocumentStore } from "./types.js";

/** What the store held at the start. */
export type KeptDocument =
  | { readonly kind: "none" }
  | { readonly kind: "kept"; readonly text: string; readonly view?: string }
  | { readonly kind: "unreadable" };

/**
 * The app's side of a `WebDocumentStore`: reads it once at the start and keeps every change,
 * telling about a refused write once, until a write succeeds again.
 */
export class DocumentKeeper {
  readonly #store: WebDocumentStore | undefined;
  readonly #onRefused: () => void;
  #refused = false;

  constructor(store: WebDocumentStore | undefined, onRefused: () => void) {
    this.#store = store;
    this.#onRefused = onRefused;
  }

  read(): KeptDocument {
    if (!this.#store) return { kind: "none" };
    try {
      const text = this.#store.read();
      if (text === undefined) return { kind: "none" };
      const view = this.#store.readView?.();
      return view === undefined ? { kind: "kept", text } : { kind: "kept", text, view };
    } catch {
      return { kind: "unreadable" };
    }
  }

  /** Keeps the text, and the view the canvas shows where `view` is given. */
  keep(
    text: () => string | undefined,
    change: WebDocumentChange,
    view?: () => string | undefined,
  ): void {
    if (!this.#store) return;
    try {
      this.#store.write(text(), view === undefined ? change : { ...change, view: view() });
      this.#refused = false;
    } catch {
      if (this.#refused) return;
      this.#refused = true;
      this.#onRefused();
    }
  }
}
