/**
 * The browser's copies: the autosaved diagram, the one it last wrote over (so a replacement stays
 * reversible) and the legend's open state (guide §5.10). A blocked storage leaves the diagram in the
 * page and its link.
 */

import type { WebDocumentChange, WebDocumentStore } from "@miragon/modeler-shell/web";
import { type TtDocument, Topology } from "@miragon/team-topologies-schema-model";

const STORAGE_KEY = "tt-modeler:document:v1";
/** The key 0.10 kept its "Restore previous diagram" copy under, so that copy stays reachable. */
const PREVIOUS_KEY = `${STORAGE_KEY}:previous`;
const LEGEND_KEY = "tt-modeler:legend-open";

export type StoredDocumentResult =
  | { status: "absent" }
  | { status: "corrupt"; detail: string }
  | { status: "ok"; document: TtDocument };

type SaveOutcome = "saved" | "full" | "unavailable";

export interface BrowserDiagramStoreEvents {
  /** The stored diagram became the previous diagram, which "Restore previous diagram" opens. */
  onPreviousKept(): void;
  /** The storage is full, so the autosave is paused; told once. */
  onFull(): void;
}

/**
 * The diagram in this browser. A stored diagram of another document becomes the previous one before
 * the autosave writes over it, and one a link displaced stays until the shown one is edited, so a
 * look at a colleague's link costs no own work.
 */
export class BrowserDiagramStore implements WebDocumentStore {
  readonly #events: BrowserDiagramStoreEvents;
  #continuesStored = false;
  #previousAvailable: boolean;
  #fullAnnounced = false;

  constructor(events: BrowserDiagramStoreEvents) {
    this.#events = events;
    const previous = BrowserDiagramStore.#loadPrevious();
    this.#previousAvailable = previous.status === "ok" && !Topology.of(previous.document).isEmpty();
  }

  get previousAvailable(): boolean {
    return this.#previousAvailable;
  }

  /** The canvas shows another document: the next write may move the stored one aside. */
  documentShown(): void {
    this.#continuesStored = false;
  }

  read(): string | undefined {
    const stored = BrowserDiagramStore.#loadFromStorage();
    if (stored.status === "corrupt") {
      console.warn("[tt-modeler] Ignoring a damaged autosave:", stored.detail);
      throw new Error(stored.detail);
    }
    if (stored.status === "absent") return undefined;
    const topology = Topology.of(stored.document);
    const [idProblem] = topology.idProblems();
    if (idProblem) {
      console.warn(
        "[tt-modeler] Ignoring an autosave the canvas can't display:",
        idProblem.message,
      );
      throw new Error(idProblem.message);
    }
    return topology.isEmpty() ? undefined : topology.text(false);
  }

  write(text: string | undefined, change: WebDocumentChange): void {
    const shown = text === undefined ? undefined : Topology.parse(text).document;
    if (
      change.fromLink &&
      BrowserDiagramStore.#holdsOtherWork(BrowserDiagramStore.#loadFromStorage(), shown)
    )
      return;
    if (!this.#continuesStored && !this.#keepStoredAsPrevious(shown)) return;
    const outcome = shown
      ? BrowserDiagramStore.#writeSlot(STORAGE_KEY, shown)
      : BrowserDiagramStore.#removeSlot(STORAGE_KEY);
    if (outcome === "saved") this.#continuesStored = true;
    if (outcome === "full") this.#announceFull();
  }

  /** The previous diagram, taken for "Restore previous diagram"; gone, it is no longer offered. */
  takePrevious(): StoredDocumentResult {
    const previous = BrowserDiagramStore.#loadPrevious();
    if (previous.status !== "ok") this.#previousAvailable = false;
    return previous;
  }

  /** False when there was no room for the copy: then nothing is written, so no work is lost. */
  #keepStoredAsPrevious(shown: TtDocument | undefined): boolean {
    const stored = BrowserDiagramStore.#loadFromStorage();
    if (stored.status !== "ok" || !BrowserDiagramStore.#holdsOtherWork(stored, shown)) return true;
    const outcome = BrowserDiagramStore.#writeSlot(PREVIOUS_KEY, stored.document);
    if (outcome === "full") {
      this.#announceFull();
      return false;
    }
    if (outcome === "saved" && !this.#previousAvailable) {
      this.#previousAvailable = true;
      this.#events.onPreviousKept();
    }
    return true;
  }

  #announceFull(): void {
    if (this.#fullAnnounced) return;
    this.#fullAnnounced = true;
    this.#events.onFull();
  }

  static #storage(): Storage | undefined {
    try {
      return window.localStorage ?? undefined;
    } catch {
      return undefined;
    }
  }

  static #isQuotaError(error: unknown): boolean {
    return (
      error instanceof DOMException &&
      (error.name === "QuotaExceededError" ||
        error.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
        error.code === 22)
    );
  }

  static #writeSlot(key: string, doc: TtDocument): SaveOutcome {
    const store = BrowserDiagramStore.#storage();
    if (!store) return "unavailable";
    try {
      store.setItem(key, Topology.of(doc).text(false));
      return "saved";
    } catch (error) {
      return BrowserDiagramStore.#isQuotaError(error) ? "full" : "unavailable";
    }
  }

  static #removeSlot(key: string): SaveOutcome {
    const store = BrowserDiagramStore.#storage();
    if (!store) return "unavailable";
    try {
      store.removeItem(key);
      return "saved";
    } catch {
      return "unavailable";
    }
  }

  static #readSlot(key: string): StoredDocumentResult {
    try {
      const raw = BrowserDiagramStore.#storage()?.getItem(key);
      if (!raw) return { status: "absent" };
      return { status: "ok", document: Topology.parse(raw).document };
    } catch (error) {
      return { status: "corrupt", detail: error instanceof Error ? error.message : String(error) };
    }
  }

  static #loadFromStorage(): StoredDocumentResult {
    return BrowserDiagramStore.#readSlot(STORAGE_KEY);
  }

  static #loadPrevious(): StoredDocumentResult {
    return BrowserDiagramStore.#readSlot(PREVIOUS_KEY);
  }

  /** A stored diagram worth keeping that is not this one: a link or a replacement would cost it. */
  static #holdsOtherWork(stored: StoredDocumentResult, shown: TtDocument | undefined): boolean {
    if (stored.status !== "ok" || Topology.of(stored.document).isEmpty()) return false;
    return !shown || !Topology.of(stored.document).equals(Topology.of(shown));
  }
}

/** The legend's open state the visitor chose last, kept across sessions (guide §5.10). */
export class LegendPreference {
  constructor(private readonly storageKey = LEGEND_KEY) {}

  read(): boolean | undefined {
    try {
      const stored = window.localStorage?.getItem(this.storageKey);
      return stored === "true" ? true : stored === "false" ? false : undefined;
    } catch {
      return undefined;
    }
  }

  write(open: boolean): void {
    try {
      window.localStorage?.setItem(this.storageKey, String(open));
    } catch {
      // The legend still follows the choice for this visit.
    }
  }
}
