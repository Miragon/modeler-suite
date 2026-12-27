import type { WebDocumentStore } from "@miragon/modeler-shell/web";
import {
  ContextMap,
  parseDocument,
  serializeDocumentText,
} from "@miragon/context-maps-schema-model";

/**
 * The browser's copy of the working map, so a reload never loses work. A copy this version cannot
 * open is neither handed out nor overwritten by an empty map, so a newer modeler still finds it.
 */
export class BrowserMapStore implements WebDocumentStore {
  static readonly KEY = "cm-modeler:document:v1";

  #lostDocument = false;

  constructor(private readonly storage: () => Storage | undefined) {}

  /** Whether the last read found a copy that is no map this version can open. */
  get lostDocument(): boolean {
    return this.#lostDocument;
  }

  /** The kept map's file text; undefined for none and for an empty map, which starts afresh. */
  read(): string | undefined {
    let raw: string | null | undefined;
    try {
      raw = this.storage()?.getItem(BrowserMapStore.KEY);
    } catch {
      return undefined;
    }
    if (!raw) return undefined;
    const document = this.#parsed(raw);
    this.#lostDocument = document === undefined;
    if (!document || ContextMap.of(document).isEmpty()) return undefined;
    return serializeDocumentText(document);
  }

  write(text: string | undefined): void {
    if (text === undefined && this.#lostDocument) return;
    try {
      const store = this.storage();
      if (text === undefined) store?.removeItem(BrowserMapStore.KEY);
      else store?.setItem(BrowserMapStore.KEY, JSON.stringify(JSON.parse(text)));
      this.#lostDocument = false;
    } catch (error) {
      if (BrowserMapStore.#isQuotaError(error)) throw error;
    }
  }

  #parsed(raw: string) {
    try {
      const parsed = parseDocument(JSON.parse(raw));
      if (parsed.ok) return parsed.document;
      console.warn("[cm-modeler] Ignoring a corrupted autosave:", parsed.error);
    } catch (error) {
      console.warn("[cm-modeler] Could not read the autosave:", error);
    }
    return undefined;
  }

  static #isQuotaError(error: unknown): boolean {
    return (
      error instanceof DOMException &&
      (error.name === "QuotaExceededError" ||
        error.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
        error.code === 22)
    );
  }
}
