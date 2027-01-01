import type { WebDocumentStore } from "@miragon/modeler-shell/web";

/**
 * The autosave in this browser, restored on a visit without a link. A blocked storage throws
 * on neither read nor write; a kept text that is no story is handed out for the shell to refuse.
 */
export class BrowserDocumentStore implements WebDocumentStore {
  /** The key the start screen's script checks before the first paint, too (vite.config.ts). */
  static readonly KEY = "domain-storytelling-modeler.document";

  constructor(private readonly storage: Storage) {}

  read(): string | undefined {
    try {
      return this.storage.getItem(BrowserDocumentStore.KEY) ?? undefined;
    } catch {
      return undefined;
    }
  }

  write(text: string | undefined): void {
    try {
      if (text === undefined) this.storage.removeItem(BrowserDocumentStore.KEY);
      else this.storage.setItem(BrowserDocumentStore.KEY, text);
    } catch {
      // The story still lives in the page and in its link.
    }
  }
}
