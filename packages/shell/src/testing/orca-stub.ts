import type {
  OrcaDisposable,
  OrcaDocumentSession,
  OrcaEditorApi,
  OrcaSaveAsRequest,
  OrcaSaveAsResult,
  OrcaSessionOptions,
  OrcaTextMerge,
} from "../orca/webview/index.js";
import { type CspViolation, PageFailures } from "./failures.js";

/*
 * Runs in the page, in front of a modeler's Orca editor bundle: a stand-in for Orca's editor tab
 * and frame shell, so a modeler's e2e suite runs the shell's kit and its document sync without Orca.
 * The session follows the rules of Orca's own `orca.document.session()` (plugin-authoring.md,
 * "Custom editors"): one edit in flight, a baseline that moves only when Orca accepts an edit,
 * `merge` on a refused edit and on a disk write under unsaved edits, and the outside text winning
 * without `merge`.
 */

export type OrcaColorScheme = "light" | "dark";

export interface OrcaEditorStubOptions {
  /** The file's text when the tab opens. */
  text: string;
  /** Orca's mode; default `"light"`. */
  colorScheme?: OrcaColorScheme | undefined;
  /** An agent transcript or a remote file the person may not change. */
  readOnly?: boolean | undefined;
  /** The desktop app's `orca.files`; default `true`. Browser clients have none. */
  files?: boolean | undefined;
}

/** One `applyEdit` the session sent, with the refusal's code when Orca refused it. */
export interface OrcaStubEdit {
  baseVersion: number;
  text: string;
  refused?: "conflict" | "not_permitted" | undefined;
}

export interface OrcaEditorStub {
  /** The tab's buffer: what a save writes. */
  readonly text: string;
  /** The file on disk. */
  readonly disk: string;
  /** Whether the tab has unsaved edits. */
  readonly dirty: boolean;
  /** Whether Orca shows its Reload/Overwrite banner over the tab. */
  readonly banner: boolean;
  /** Every edit the session sent, refused ones included. */
  readonly edits: readonly OrcaStubEdit[];
  /** Every `orca.files.saveAs` request. */
  readonly saved: readonly OrcaSaveAsRequest[];
  /** Whether the editor passed `merge` to its session. */
  readonly merges: boolean;
  /** An outside change Orca hands a clean tab: an agent's write, Git, the Source view. */
  replace(text: string): void;
  /** The next `applyEdit` is refused with `conflict`, as when the file changed during the edit. */
  conflictNext(): void;
  /**
   * An agent writes the file on disk while the tab has unsaved edits. With `merge` the session
   * merges it into the draft and the tab stays dirty; without it, or when `merge` throws, Orca shows
   * its banner. A clean tab takes the text as `replace` does.
   */
  diskWriteWhileDirty(text: string): void;
  /** The banner's Reload: the tab takes the disk's text and the draft is gone. */
  reload(): void;
  /** The banner's Overwrite, or a plain save: Orca asks the editor to flush, then writes the buffer. */
  save(): Promise<void>;
  setColorScheme(colorScheme: OrcaColorScheme): void;
  /** Sends what the session holds back and settles once Orca answered, as before a save. */
  idle(): Promise<void>;
  cspViolations(): readonly CspViolation[];
  errors(): readonly string[];
}

export type OrcaStubWindow = Window & {
  __modelerShellOrcaStub?: OrcaEditorStub;
  orca?: OrcaEditorApi;
};

interface OrcaDocument {
  version: number;
  readOnly: boolean;
  text: string;
  /** The disk's text the tab's unsaved edits started from, on a disk write under them. */
  ancestor?: string | undefined;
}

class RefusedEdit extends Error {
  constructor(readonly code: "conflict" | "not_permitted") {
    super(code);
  }
}

interface SessionHost {
  current(): OrcaDocument;
  applyEdit(baseVersion: number, text: string): Promise<void>;
  onDocument(listener: (document: OrcaDocument) => void): OrcaDisposable;
  onFlush(listener: () => Promise<void> | undefined): OrcaDisposable;
  announceMerges(): void;
}

/**
 * The document session the Orca stub hands out.
 */
class StubDocumentSession implements OrcaDocumentSession {
  readonly #host: SessionHost;
  readonly #merge: OrcaTextMerge | null;
  readonly #debounceMs: number;
  readonly #replaced = new Set<(value: string) => void>();
  readonly #documents: OrcaDisposable;
  readonly #flushes: OrcaDisposable;
  #document: OrcaDocument;
  #base: string;
  #baseVersion: number;
  #value: string;
  #dirty = false;
  #generation = 0;
  #sentGeneration = 0;
  #discards = 0;
  #inFlight: Promise<void> | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #disposed = false;

  constructor(host: SessionHost, options: OrcaSessionOptions) {
    this.#host = host;
    this.#merge = typeof options.merge === "function" ? options.merge : null;
    this.#debounceMs = options.debounceMs ?? 250;
    this.#document = host.current();
    this.#base = this.#document.text;
    this.#baseVersion = this.#document.version;
    this.#value = this.#base;
    this.#documents = host.onDocument((next) => this.#onDocument(next));
    this.#flushes = host.onFlush(() =>
      this.#disposed || this.#document.readOnly ? undefined : this.#flush(),
    );
    if (this.#merge) host.announceMerges();
    Object.freeze(this);
  }

  get value(): string {
    return this.#value;
  }

  get readOnly(): boolean {
    return this.#document.readOnly;
  }

  change(next: string): void {
    if (this.#disposed || this.#document.readOnly) return;
    this.#value = next;
    this.#generation += 1;
    this.#dirty = true;
    this.#clearTimer();
    this.#timer = setTimeout(() => {
      this.#timer = null;
      if (!this.#inFlight) this.#send().catch(() => undefined);
    }, this.#debounceMs);
  }

  flush(): Promise<void> {
    return this.#flush().then(() => undefined);
  }

  onReplace(listener: (value: string) => void): OrcaDisposable {
    const entry = (next: string): void => listener(next);
    this.#replaced.add(entry);
    return Object.freeze({ dispose: () => void this.#replaced.delete(entry) });
  }

  dispose(): void {
    this.#disposed = true;
    this.#clearTimer();
    this.#documents.dispose();
    this.#flushes.dispose();
    this.#replaced.clear();
  }

  #emitReplace(next: string): void {
    for (const listener of [...this.#replaced]) {
      try {
        listener(next);
      } catch (error) {
        console.error(error);
      }
    }
  }

  #clearTimer(): void {
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = null;
  }

  #rebase(next: OrcaDocument): string {
    this.#document = next;
    this.#base = next.text;
    this.#baseVersion = next.version;
    return this.#base;
  }

  #refused(error: unknown): Promise<void> {
    if (
      this.#disposed ||
      !(error instanceof RefusedEdit) ||
      error.code !== "conflict" ||
      this.#document.version === this.#baseVersion
    ) {
      throw error;
    }
    const previous = this.#base;
    const mine = this.#value;
    const outside = this.#rebase(this.#document);
    if (!this.#merge) {
      this.#value = outside;
      this.#dirty = false;
      this.#discards += 1;
      this.#emitReplace(outside);
      throw error;
    }
    this.#value = this.#merge(previous, outside, mine);
    this.#emitReplace(this.#value);
    return this.#send();
  }

  #send(): Promise<void> {
    this.#clearTimer();
    if (this.#disposed) return Promise.resolve();
    const sent = this.#value;
    this.#sentGeneration = this.#generation;
    const mine = this.#sentGeneration;
    const attempt = this.#host.applyEdit(this.#baseVersion, sent).then(
      () => {
        this.#base = sent;
        if (this.#generation === mine) this.#dirty = false;
      },
      (error: unknown) => this.#refused(error),
    );
    this.#inFlight = attempt;
    const settled = (): void => {
      if (this.#inFlight === attempt) this.#inFlight = null;
      if (
        !this.#disposed &&
        this.#dirty &&
        this.#generation !== this.#sentGeneration &&
        this.#timer === null &&
        !this.#inFlight
      ) {
        this.#send().catch(() => undefined);
      }
    };
    attempt.then(settled, settled);
    return attempt;
  }

  #flush(): Promise<void> {
    this.#clearTimer();
    if (this.#disposed) return Promise.resolve();
    const current =
      this.#inFlight ?? (this.#dirty && !this.#document.readOnly ? this.#send() : null);
    if (!current) return Promise.resolve();
    const waited = this.#sentGeneration;
    const discarded = this.#discards;
    return current.then(
      () => (this.#generation !== waited ? this.#flush() : undefined),
      (error: unknown) => {
        if (!this.#disposed && this.#generation !== waited && this.#discards === discarded) {
          return this.#flush();
        }
        throw error;
      },
    );
  }

  #onDocument(next: OrcaDocument): void {
    if (this.#disposed || next.version === this.#document.version) return;
    if (next.ancestor !== undefined && this.#merge) {
      let merged: string;
      try {
        merged = this.#merge(next.ancestor, next.text, this.#value);
      } catch (error) {
        console.error(error);
        return;
      }
      this.#rebase(next);
      this.#value = merged;
      this.#dirty = true;
      this.#generation += 1;
      this.#emitReplace(this.#value);
      if (!this.#inFlight) this.#send().catch(() => undefined);
      return;
    }
    this.#document = next;
    if (this.#dirty || this.#inFlight) return;
    if (next.text === this.#base) {
      this.#baseVersion = next.version;
      return;
    }
    this.#value = this.#rebase(next);
    this.#emitReplace(this.#value);
  }
}

/**
 * Stands in for Orca around an editor frame: `<html>` with Orca's `light`/`dark` class,
 * `window.orca` with `document.session()`, `files.saveAs` and `on("theme")`, and an editor tab
 * that keeps the buffer, the disk and the banner. From then on it records CSP violations and
 * errors. Call it before the editor's code runs; also exposed as `window.__modelerShellOrcaStub`.
 */
export function installOrcaEditorStub(options: OrcaEditorStubOptions): OrcaEditorStub {
  const stub = new InstalledOrcaStub(options);
  (window as OrcaStubWindow).__modelerShellOrcaStub = stub;
  return stub;
}

/**
 * Orca around one editor frame: its mode, the editor tab's buffer, disk and banner, and what the
 * frame saved, edited and failed with.
 */
class InstalledOrcaStub implements OrcaEditorStub {
  readonly #options: OrcaEditorStubOptions;
  readonly #failures: PageFailures;
  readonly #edits: OrcaStubEdit[] = [];
  readonly #saved: OrcaSaveAsRequest[] = [];
  readonly #documentListeners = new Set<(document: OrcaDocument) => void>();
  readonly #flushListeners = new Set<() => Promise<void> | undefined>();
  readonly #themeListeners = new Set<(theme: { colorScheme: string }) => void>();
  #colorScheme: OrcaColorScheme;
  #document: OrcaDocument;
  #disk: string;
  #buffer: string;
  #banner = false;
  #merges = false;
  #refuseNext = false;

  constructor(options: OrcaEditorStubOptions) {
    this.#options = options;
    this.#failures = new PageFailures();
    this.#colorScheme = options.colorScheme ?? "light";
    this.#document = { version: 1, readOnly: options.readOnly === true, text: options.text };
    this.#disk = options.text;
    this.#buffer = options.text;
    this.#showMode();
    (window as OrcaStubWindow).orca = this.#api();
  }

  get text(): string {
    return this.#buffer;
  }

  get disk(): string {
    return this.#disk;
  }

  get dirty(): boolean {
    return this.#buffer !== this.#disk;
  }

  get banner(): boolean {
    return this.#banner;
  }

  get edits(): readonly OrcaStubEdit[] {
    return this.#edits;
  }

  get saved(): readonly OrcaSaveAsRequest[] {
    return this.#saved;
  }

  get merges(): boolean {
    return this.#merges;
  }

  replace(text: string): void {
    this.#disk = text;
    this.#buffer = text;
    this.#banner = false;
    this.#deliver({ version: this.#document.version + 1, readOnly: this.#document.readOnly, text });
  }

  conflictNext(): void {
    this.#refuseNext = true;
  }

  diskWriteWhileDirty(text: string): void {
    if (this.#buffer === this.#disk) {
      this.replace(text);
      return;
    }
    const ancestor = this.#disk;
    this.#disk = text;
    if (!this.#merges) {
      this.#banner = true;
      return;
    }
    const { version, readOnly } = this.#document;
    this.#deliver({ version: version + 1, readOnly, text, ancestor });
  }

  reload(): void {
    this.replace(this.#disk);
  }

  async save(): Promise<void> {
    await this.#flushAll();
    this.#disk = this.#buffer;
    this.#banner = false;
  }

  setColorScheme(next: OrcaColorScheme): void {
    this.#colorScheme = next;
    this.#showMode();
    for (const listener of [...this.#themeListeners]) listener({ colorScheme: next });
  }

  async idle(): Promise<void> {
    await InstalledOrcaStub.#later();
    await this.#flushAll();
  }

  cspViolations(): readonly CspViolation[] {
    return this.#failures.violations;
  }

  errors(): readonly string[] {
    return this.#failures.errors;
  }

  #flushAll(): Promise<unknown> {
    return Promise.allSettled(
      [...this.#flushListeners].map((flush) => flush() ?? Promise.resolve()),
    );
  }

  #showMode(): void {
    const html = globalThis.document.documentElement;
    html.classList.remove("light", "dark");
    html.classList.add(this.#colorScheme);
  }

  #deliver(next: OrcaDocument): void {
    this.#document = next;
    void InstalledOrcaStub.#later().then(() => {
      for (const listener of [...this.#documentListeners]) listener(next);
    });
  }

  async #applyEdit(baseVersion: number, text: string): Promise<void> {
    await InstalledOrcaStub.#later();
    if (this.#document.readOnly) {
      this.#edits.push({ baseVersion, text, refused: "not_permitted" });
      throw new RefusedEdit("not_permitted");
    }
    if (this.#refuseNext || baseVersion !== this.#document.version) {
      this.#refuseNext = false;
      this.#edits.push({ baseVersion, text, refused: "conflict" });
      throw new RefusedEdit("conflict");
    }
    this.#edits.push({ baseVersion, text });
    this.#document = { ...this.#document, text, ancestor: undefined };
    this.#buffer = text;
  }

  #sessionHost(): SessionHost {
    const documentListeners = this.#documentListeners;
    const flushListeners = this.#flushListeners;
    return {
      current: () => this.#document,
      applyEdit: (baseVersion, text) => this.#applyEdit(baseVersion, text),
      onDocument(listener) {
        documentListeners.add(listener);
        return { dispose: () => void documentListeners.delete(listener) };
      },
      onFlush(listener) {
        flushListeners.add(listener);
        return { dispose: () => void flushListeners.delete(listener) };
      },
      announceMerges: () => {
        this.#merges = true;
      },
    };
  }

  #api(): OrcaEditorApi {
    const themeListeners = this.#themeListeners;
    return Object.freeze({
      document: Object.freeze({
        session: async (sessionOptions: OrcaSessionOptions = {}) => {
          await InstalledOrcaStub.#later();
          return new StubDocumentSession(this.#sessionHost(), {
            ...sessionOptions,
            merge:
              sessionOptions.merge &&
              ((lastSynced: string, external: string, draft: string) => {
                try {
                  return sessionOptions.merge!(lastSynced, external, draft);
                } catch (error) {
                  this.#banner = true;
                  throw error;
                }
              }),
          });
        },
      }),
      ...(this.#options.files === false
        ? {}
        : {
            files: Object.freeze({
              saveAs: async (request: OrcaSaveAsRequest): Promise<OrcaSaveAsResult> => {
                this.#saved.push(request);
                return { status: "saved" };
              },
            }),
          }),
      on(event: "theme", callback: (theme: { colorScheme: string }) => void) {
        if (event !== "theme") throw new Error(`the Orca stub knows no event ${String(event)}`);
        themeListeners.add(callback);
        return { dispose: () => void themeListeners.delete(callback) };
      },
    });
  }

  /** A task later, as a message from Orca's window arrives. */
  static #later(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }
}
