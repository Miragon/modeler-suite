import type { DocumentImportContext } from "@miragon/modeler-shell/ide";
import type { BoardSignal } from "./board-signal.js";
import { VersionConflictError, type BoardStore, type StoredBoard } from "./board-store.js";

/** The notation's three-way merge (`ModelTextMerge` of `@miragon/modeler-api`); throws on a conflict. */
export type BoardTextMerge = (base: string, outside: string, draft: string) => string;

export interface BoardSyncOptions {
  store: BoardStore;
  importText(text: string, context: DocumentImportContext): Promise<boolean>;
  exportText(reconciledText: string): string;
  canWrite?: (() => boolean) | undefined;
  merge: BoardTextMerge;
  /**
   * A change made elsewhere could not be merged with the user's: Confluence's version is shown, and
   * `restoreMine` brings the user's edit back as the next version.
   */
  onConflict(error: unknown, restoreMine: () => void): void;
  /** Tells the board's other open copies about a saved version, and hears theirs. */
  signal?: BoardSignal | undefined;
  /** Called with each version this board saved. */
  onSaved?: ((version: number) => void) | undefined;
  onSaveFailed(error: unknown): void;
  /** Quiet time after an edit before it is uploaded, default 800 ms. */
  saveDelayMs?: number | undefined;
  /**
   * How often the store is checked for changes made elsewhere, default 15 s; 0 never. Confluence
   * rate-limits a user's requests (HTTP 429), so a failed check doubles the pause, up to 2 minutes.
   */
  pollMs?: number | undefined;
}

export interface BoardSync {
  readonly pushEdit: () => void;
  readonly ready: Promise<void>;
  /** Resolves once every queued import, save and check has settled. */
  readonly idle: () => Promise<void>;
  /** Writes `text` as the user's change and shows it, as the empty-board hint's example. */
  readonly replaceDocument: (text: string) => void;
  /** Uploads a pending edit at once instead of after the quiet time. */
  readonly flush: () => Promise<void>;
  readonly disconnect: () => void;
}

/**
 * Keeps the canvas and the board's store in step. Confluence's version of the board is the base:
 * before an upload, and every `pollMs`, a newer version written elsewhere (another browser, an agent
 * through the REST API) is merged into the user's unsaved edits; a write Confluence refuses as
 * stale gets the newer version merged in the same way.
 */
export async function connectBoardSync(options: BoardSyncOptions): Promise<BoardSync> {
  const { store, merge } = options;
  const saveDelayMs = options.saveDelayMs ?? 800;
  const pollMs = options.pollMs ?? 15_000;

  let saved: StoredBoard = { text: "", version: 0 };
  let reconciledText = "";
  let initialized = false;
  let disconnected = false;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let work: Promise<void> = Promise.resolve();

  function enqueue(task: () => Promise<void>): Promise<void> {
    work = work.then(task).catch((error: unknown) => {
      console.error("event-storming-confluence: sync step failed", error);
    });
    return work;
  }

  async function show(text: string): Promise<void> {
    const first = !initialized;
    try {
      if (await options.importText(text, { first, reconciledText })) reconciledText = text;
    } finally {
      initialized = true;
    }
  }

  function scheduleSave(): void {
    if (disconnected) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void enqueue(save), saveDelayMs);
  }

  const hasUnsavedEdit = (): boolean => reconciledText !== saved.text;

  /**
   * The user's text with the changes from `base` to `outside` merged in. A conflict is reported and
   * `outside` wins: the board then shows what Confluence keeps.
   */
  function mergedWithUserText(base: string, outside: string): string {
    const draft = reconciledText;
    if (draft === base) return outside;
    try {
      return merge(base, outside, draft);
    } catch (error) {
      options.onConflict(error, () => replaceDocument(draft));
      return outside;
    }
  }

  /** A newer version written elsewhere becomes the base, with the user's edits merged in. */
  async function absorb(outside: StoredBoard): Promise<void> {
    const next = mergedWithUserText(saved.text, outside.text);
    saved = outside;
    if (next !== reconciledText) await show(next);
    if (hasUnsavedEdit()) scheduleSave();
  }

  async function save(): Promise<void> {
    if (!hasUnsavedEdit()) return;
    try {
      if ((await store.currentVersion()) !== saved.version) {
        await absorb(await store.read());
        return;
      }
      const draft = reconciledText;
      saved = { text: draft, version: await store.write(draft, saved.version) };
      options.signal?.announce(saved.version);
      options.onSaved?.(saved.version);
    } catch (error) {
      if (error instanceof VersionConflictError) await absorb(await store.read());
      else options.onSaveFailed(error);
    }
  }

  let failedChecks = 0;
  let checksPausedUntil = 0;

  async function checkForOutsideChanges(): Promise<void> {
    if (hasUnsavedEdit() || Date.now() < checksPausedUntil) return;
    try {
      const version = await store.currentVersion();
      if (version > saved.version) await absorb(await store.read());
      failedChecks = 0;
    } catch (error) {
      failedChecks += 1;
      checksPausedUntil = Date.now() + Math.min(pollMs * 2 ** failedChecks, 120_000);
      throw error;
    }
  }

  function replaceDocument(text: string): void {
    void enqueue(async () => {
      await show(text);
      scheduleSave();
    });
  }

  const ready = enqueue(async () => {
    saved = await store.read();
    await show(saved.text);
  });
  const poll =
    pollMs > 0 ? setInterval(() => void enqueue(checkForOutsideChanges), pollMs) : undefined;
  const stopListening = options.signal?.listen((version) => {
    if (version > saved.version) void enqueue(checkForOutsideChanges);
  });

  return {
    pushEdit: () => {
      if (!initialized || disconnected || (options.canWrite && !options.canWrite())) return;
      const text = options.exportText(reconciledText);
      if (text === reconciledText) return;
      reconciledText = text;
      scheduleSave();
    },
    ready,
    idle: () => work,
    replaceDocument,
    flush: () => {
      clearTimeout(saveTimer);
      return enqueue(save);
    },
    disconnect: () => {
      disconnected = true;
      clearTimeout(saveTimer);
      clearInterval(poll);
      stopListening?.();
    },
  };
}
