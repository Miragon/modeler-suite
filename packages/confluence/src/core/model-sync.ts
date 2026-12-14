import type { ModelTextMerge } from "@miragon/modeler-api";
import type { ModelVersion } from "./model-version.js";
import { VersionConflictError, type ModelChannel, type ModelRepository } from "./ports.js";
import { StoredModel } from "./stored-model.js";

/** What the sync needs of the canvas; the host adapts the shell's document options to it. */
export interface ModelCanvas {
  /** Shows `text`; false when the canvas could not read it and kept what it showed. */
  importText(text: string, context: { first: boolean; reconciledText: string }): Promise<boolean>;
  /** The canvas's text, given the text it showed last. */
  exportText(reconciledText: string): string;
  canWrite(): boolean;
}

/** What the sync tells the user. */
export interface SyncNotices {
  /**
   * A change made elsewhere could not be merged with the user's: the saved version is shown, and
   * `restoreMine` brings the user's edit back as the next version.
   */
  conflict(error: unknown, restoreMine: () => void): void;
  /** A save failed for the first time in a row; the sync tries it again on its own. */
  saveFailed(error: unknown): void;
}

export interface ModelSyncOptions {
  repository: ModelRepository;
  canvas: ModelCanvas;
  merge: ModelTextMerge;
  notices: SyncNotices;
  /** Tells the model's other open copies about a saved version, and hears theirs. */
  channel?: ModelChannel | undefined;
  /** Called with each version this copy saved. */
  onSaved?: ((version: ModelVersion) => void) | undefined;
  /** Quiet time after an edit before it is uploaded, default 800 ms. */
  saveDelayMs?: number | undefined;
  /**
   * How often the repository is checked for changes made elsewhere, default 15 s; 0 never.
   * Confluence rate-limits a user's requests (HTTP 429), so a failed check doubles the pause.
   */
  pollMs?: number | undefined;
}

const MAX_CHECK_PAUSE_MS = 120_000;

/**
 * Keeps the canvas and the model's repository in step. The repository's version is the base:
 * before an upload, on a channel announcement and every `pollMs`, a newer version written elsewhere
 * (another browser, an agent) is merged into the user's unsaved edits; a write refused as stale
 * gets the newer version merged in the same way.
 */
export class ModelSync {
  readonly #options: ModelSyncOptions;
  readonly #saveDelayMs: number;
  readonly #pollMs: number;
  #saved = StoredModel.empty;
  #reconciledText = "";
  /** The canvas refused the last text it was given and still shows an older one. */
  #importRejected = false;
  #initialized = false;
  #disconnected = false;
  #saveTimer: ReturnType<typeof setTimeout> | undefined;
  #poll: ReturnType<typeof setInterval> | undefined;
  #stopListening: (() => void) | undefined;
  #work: Promise<void> = Promise.resolve();
  #failedChecks = 0;
  #checksPausedUntil = 0;
  #failedSaves = 0;

  /** Resolves once the model's current version is on the canvas. */
  readonly ready: Promise<void>;

  /** The version the canvas builds on: the one last read or saved. */
  get version(): ModelVersion {
    return this.#saved.version;
  }

  constructor(options: ModelSyncOptions) {
    this.#options = options;
    this.#saveDelayMs = options.saveDelayMs ?? 800;
    this.#pollMs = options.pollMs ?? 15_000;
    this.ready = this.#enqueue(async () => {
      this.#saved = await options.repository.read();
      await this.#show(this.#saved.text);
    });
    if (this.#pollMs > 0) {
      this.#poll = setInterval(
        () => void this.#enqueue(() => this.#checkForOutsideChanges()),
        this.#pollMs,
      );
    }
    this.#stopListening = options.channel?.listen((version) => {
      if (version.isNewerThan(this.#saved.version)) {
        void this.#enqueue(() => this.#checkForOutsideChanges());
      }
    });
  }

  /** The canvas changed: its text is saved once the user pauses. */
  pushEdit(): void {
    if (!this.#initialized || this.#disconnected || !this.#options.canvas.canWrite()) return;
    const text = this.#options.canvas.exportText(this.#reconciledText);
    if (text === this.#reconciledText) return;
    this.#reconciledText = text;
    this.#scheduleSave();
  }

  /** Shows `text` as the user's change and saves it, as the empty model's example. */
  replaceDocument(text: string): void {
    void this.#enqueue(async () => {
      await this.#show(text);
      this.#scheduleSave();
    });
  }

  /** Uploads a pending edit at once instead of after the quiet time. */
  flush(): Promise<void> {
    clearTimeout(this.#saveTimer);
    return this.#enqueue(() => this.#save());
  }

  /** Resolves once every queued import, save and check has settled. */
  idle(): Promise<void> {
    return this.#work;
  }

  disconnect(): void {
    this.#disconnected = true;
    clearTimeout(this.#saveTimer);
    clearInterval(this.#poll);
    this.#stopListening?.();
  }

  #enqueue(task: () => Promise<void>): Promise<void> {
    this.#work = this.#work.then(task).catch((error: unknown) => {
      console.error("modeler-confluence: sync step failed", error);
    });
    return this.#work;
  }

  async #show(text: string): Promise<void> {
    const first = !this.#initialized;
    try {
      const context = { first, reconciledText: this.#reconciledText };
      const accepted = await this.#options.canvas.importText(text, context);
      if (accepted) this.#reconciledText = text;
      this.#importRejected = !accepted;
    } finally {
      this.#initialized = true;
    }
  }

  #scheduleSave(): void {
    if (this.#disconnected) return;
    clearTimeout(this.#saveTimer);
    this.#saveTimer = setTimeout(() => void this.#enqueue(() => this.#save()), this.#saveDelayMs);
  }

  /**
   * A text the canvas refused is no edit: what the canvas still shows must never overwrite the
   * saved version it could not read.
   */
  #hasUnsavedEdit(): boolean {
    return !this.#importRejected && this.#reconciledText !== this.#saved.text;
  }

  /**
   * The user's text with the changes from `base` to `outside` merged in. A conflict is reported and
   * `outside` wins: the canvas then shows what the repository keeps.
   */
  #mergedWithUserText(base: string, outside: string): string {
    const draft = this.#reconciledText;
    if (draft === base) return outside;
    try {
      return this.#options.merge(base, outside, draft);
    } catch (error) {
      this.#options.notices.conflict(error, () => this.replaceDocument(draft));
      return outside;
    }
  }

  /** A newer version written elsewhere becomes the base, with the user's edits merged in. */
  async #absorb(outside: StoredModel): Promise<void> {
    const next = this.#importRejected
      ? outside.text
      : this.#mergedWithUserText(this.#saved.text, outside.text);
    this.#saved = outside;
    if (next !== this.#reconciledText) await this.#show(next);
    if (this.#hasUnsavedEdit()) this.#scheduleSave();
  }

  async #save(): Promise<void> {
    if (!this.#hasUnsavedEdit() || !this.#options.canvas.canWrite()) return;
    const { repository, channel, onSaved, notices } = this.#options;
    try {
      if (!(await repository.currentVersion()).equals(this.#saved.version)) {
        await this.#absorb(await repository.read());
        return;
      }
      const draft = this.#reconciledText;
      const version = await repository.write(draft, this.#saved.version);
      this.#saved = new StoredModel(draft, version);
      this.#failedSaves = 0;
      channel?.announce(version);
      onSaved?.(version);
    } catch (error) {
      if (error instanceof VersionConflictError) await this.#absorb(await repository.read());
      else this.#retrySave(error, notices);
    }
  }

  /**
   * A save refused for another reason than a newer version, such as Confluence's rate limit (HTTP
   * 429) or a dropped connection, is tried again at growing intervals, so the edit is not left
   * unsaved until the user's next one. The user hears of the first failure in a row only.
   */
  #retrySave(error: unknown, notices: SyncNotices): void {
    this.#failedSaves += 1;
    if (!this.#disconnected) {
      clearTimeout(this.#saveTimer);
      const pause = Math.min(this.#saveDelayMs * 2 ** this.#failedSaves, MAX_CHECK_PAUSE_MS);
      this.#saveTimer = setTimeout(() => void this.#enqueue(() => this.#save()), pause);
    }
    if (this.#failedSaves === 1) notices.saveFailed(error);
  }

  async #checkForOutsideChanges(): Promise<void> {
    if (this.#hasUnsavedEdit() || Date.now() < this.#checksPausedUntil) return;
    const { repository } = this.#options;
    try {
      const version = await repository.currentVersion();
      if (version.isNewerThan(this.#saved.version)) await this.#absorb(await repository.read());
      this.#failedChecks = 0;
    } catch (error) {
      this.#failedChecks += 1;
      const pause = Math.min(this.#pollMs * 2 ** this.#failedChecks, MAX_CHECK_PAUSE_MS);
      this.#checksPausedUntil = Date.now() + pause;
      throw error;
    }
  }
}
