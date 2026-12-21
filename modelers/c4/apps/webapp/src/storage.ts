/*
 * The autosave: the open workspace's text and the view on the canvas, kept in this browser and
 * restored on a visit without a link, plus whether the legend was open. A blocked storage (private
 * mode, a policy) keeps nothing; the workspace still lives in the page and in its link.
 */
import type { ViewKey } from "@miragon/c4-schema-model";
import type { WebDocumentChange, WebDocumentStore } from "@miragon/modeler-shell/web";

const DOCUMENT_KEY = "c4-modeler.document";
const VIEW_KEY = "c4-modeler.view";
const LEGEND_KEY = "c4-modeler.legend";

/** One key of the browser's storage. Nothing throws: a refused storage keeps nothing. */
class StoredValue {
  readonly #key: string;

  constructor(key: string) {
    this.#key = key;
  }

  /** Reads the storage, or undefined where the browser refuses it (the getter itself may throw). */
  static #storage(): Storage | undefined {
    try {
      return globalThis.localStorage ?? undefined;
    } catch {
      return undefined;
    }
  }

  read(): string | undefined {
    try {
      return StoredValue.#storage()?.getItem(this.#key) ?? undefined;
    } catch {
      return undefined;
    }
  }

  write(value: string): void {
    try {
      StoredValue.#storage()?.setItem(this.#key, value);
    } catch {
      // A full or blocked storage: the workspace still lives in the page and in its link.
    }
  }

  remove(): void {
    try {
      StoredValue.#storage()?.removeItem(this.#key);
    } catch {
      // Nothing was stored.
    }
  }
}

/**
 * The autosave as the shell's web app keeps it: the workspace's text under one key, the view on
 * the canvas under another.
 */
export class BrowserWorkspaceStore implements WebDocumentStore {
  readonly #document = new StoredValue(DOCUMENT_KEY);
  readonly #view = new StoredValue(VIEW_KEY);

  read(): string | undefined {
    return this.#document.read();
  }

  readView(): ViewKey | undefined {
    return this.#document.read() === undefined ? undefined : this.#view.read() || undefined;
  }

  write(text: string | undefined, change: WebDocumentChange): void {
    if (text === undefined) {
      this.#document.remove();
      this.#view.remove();
      return;
    }
    this.#document.write(text);
    this.#view.write(change.view ?? "");
  }
}

/** Whether the legend was open on the last visit. */
export class LegendStorage {
  readonly #legend = new StoredValue(LEGEND_KEY);

  /** Undefined before the first toggle. */
  readOpen(): boolean | undefined {
    const stored = this.#legend.read();
    return stored === undefined ? undefined : stored === "open";
  }

  writeOpen(open: boolean): void {
    this.#legend.write(open ? "open" : "closed");
  }
}
