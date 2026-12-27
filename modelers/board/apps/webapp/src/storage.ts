/**
 * What the web app keeps in this browser: of the example the board's text and every file a
 * person changed or added, and which document was open, the example or a board of its own.
 * There is no disk behind the app, so this is all that outlives a reload. A blocked or full
 * storage (private mode, a policy, a quota) never stops the app: a save answers false and the
 * changes stay in the page.
 */
import { fromBase64, isNewAssetPath, toBase64, type MemoryFile } from "@miragon/board-files";

/** What the app uses of `window.localStorage`, so that a test hands in a store of its own. */
export type KeyValueStore = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;

/** The example the app starts from: the board's text and the files of its repository by path. */
export interface ExampleRepository {
  readonly board: string;
  readonly files: Readonly<Record<string, MemoryFile>>;
}

export interface AppStorage {
  /** the board text to start with: the kept one, or the example's */
  board(): string;
  /** the repository to start with: the example, with every kept file in its place */
  files(): Record<string, MemoryFile>;
  /** each answers whether the browser took it; the example's own text is kept by forgetting */
  keepBoard(text: string): boolean;
  keepText(path: string, text: string): boolean;
  keepBytes(path: string, bytes: Uint8Array, mime: string): boolean;
  /**
   * Forgets every kept picture `shown` does not name. A picture is kept when it is stored, and
   * its node may go a moment later. Within one life of the page an undo brings the node back; a
   * restart has no undo, and without this the bytes would fill the browser's storage for good.
   */
  forgetPictures(shown: ReadonlySet<string>): void;
  /** forgets everything kept: the next start shows the example */
  reset(): void;
  /** everything kept of the example as it is now, for `restore`: the way back from a reset */
  snapshot(): KeptExample;
  /** puts a snapshot in the place of what is kept; answers whether the browser took all of it */
  restore(snapshot: KeptExample): boolean;
}

/** What is kept of the example, by the storage's own keys. Opaque to whoever holds it. */
type KeptExample = Readonly<Record<string, string>>;

/** What is open in the page: the example's repository, or a board with no repository behind it. */
export type OpenDocument =
  | { readonly kind: "example" }
  | {
      readonly kind: "board";
      /** the name of the file it was opened from; undefined for a board that was made new */
      readonly name?: string | undefined;
      readonly text: string;
    };

export interface OpenStorage {
  /** what was open when the page went: undefined for nothing, and for a value of another shape */
  read(): OpenDocument | undefined;
  /** answers whether the browser took it */
  keep(document: OpenDocument): boolean;
  /** nothing is open: the next start shows the start screen */
  forget(): boolean;
  /**
   * What the editor of the open document keeps for the next visit, by the editor's own keys:
   * the view a person left the board at. It is the open document's and no other one's, so
   * whoever opens another document forgets it first.
   */
  state(key: string): unknown;
  /** answers whether the browser took it */
  keepState(key: string, value: unknown): boolean;
  forgetState(): boolean;
}

const PREFIX = "miragon-board-example:";
// Outside the example's prefix: the reset forgets the example's changes, not what is open.
const OPEN_KEY = "miragon-board:open";
const STATE_KEY = "miragon-board:open-state";
const BOARD_KEY = `${PREFIX}board`;
const TEXT_PREFIX = `${PREFIX}text:`;
const BYTES_PREFIX = `${PREFIX}bytes:`;

/**
 * What the web app keeps in the browser: the example's files, and the document that was open.
 */
export class Storages {
  constructor(private readonly store: KeyValueStore) {}

  /** A store in memory: for a browser that blocks its own, and for tests. */
  static memoryStore(): KeyValueStore {
    const values = new Map<string, string>();
    return {
      get length() {
        return values.size;
      },
      key: (index) => [...values.keys()][index] ?? null,
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => void values.set(key, value),
      removeItem: (key) => void values.delete(key),
    };
  }

  static #keptKeys(store: KeyValueStore): string[] {
    const keys: string[] = [];
    for (let index = 0; index < store.length; index++) {
      const key = store.key(index);
      if (key?.startsWith(PREFIX)) keys.push(key);
    }
    return keys;
  }

  /** the answer of a storage that may be blocked or full: `otherwise` where it throws */
  static #guarded<Answer>(ask: () => Answer, otherwise: Answer): Answer {
    try {
      return ask();
    } catch {
      return otherwise;
    }
  }

  static #bytesOf(value: string | null): MemoryFile | undefined {
    if (value === null) return undefined;
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== "object" || parsed === null) return undefined;
    const { mime, base64 } = parsed as Record<string, unknown>;
    if (typeof mime !== "string" || typeof base64 !== "string") return undefined;
    return { bytes: fromBase64(base64), mime };
  }

  app(example: ExampleRepository): AppStorage {
    const { store } = this;
    const exampleText = (path: string): string | undefined => {
      const file = Object.hasOwn(example.files, path) ? example.files[path] : undefined;
      return typeof file === "string" ? file : undefined;
    };
    const keep = (key: string, value: string, original: string | undefined): boolean =>
      Storages.#guarded(() => {
        if (value === original) store.removeItem(key);
        else store.setItem(key, value);
        return true;
      }, false);
    // A kept entry that fits no file of this example is left out: a text for a path the example
    // no longer has, a new file outside assets/, a value another program wrote.
    const keptFile = (key: string): [path: string, file: MemoryFile] | undefined => {
      if (key.startsWith(TEXT_PREFIX)) {
        const path = key.slice(TEXT_PREFIX.length);
        const text = store.getItem(key);
        return text !== null && exampleText(path) !== undefined ? [path, text] : undefined;
      }
      if (!key.startsWith(BYTES_PREFIX)) return undefined;
      const path = key.slice(BYTES_PREFIX.length);
      if (Object.hasOwn(example.files, path) || !isNewAssetPath(path)) return undefined;
      const file = Storages.#bytesOf(store.getItem(key));
      return file === undefined ? undefined : [path, file];
    };

    return {
      board: () => Storages.#guarded(() => store.getItem(BOARD_KEY), null) ?? example.board,
      files() {
        const kept = Storages.#guarded(() => Storages.#keptKeys(store), []).flatMap((key) => {
          const entry = Storages.#guarded(() => keptFile(key), undefined);
          return entry === undefined ? [] : [entry];
        });
        return { ...example.files, ...Object.fromEntries(kept) };
      },
      keepBoard: (text) => keep(BOARD_KEY, text, example.board),
      keepText: (path, text) => keep(`${TEXT_PREFIX}${path}`, text, exampleText(path)),
      keepBytes: (path, bytes, mime) =>
        Storages.#guarded(() => {
          store.setItem(
            `${BYTES_PREFIX}${path}`,
            JSON.stringify({ mime, base64: toBase64(bytes) }),
          );
          return true;
        }, false),
      forgetPictures(shown) {
        Storages.#guarded(() => {
          for (const key of Storages.#keptKeys(store)) {
            const kept = key.startsWith(BYTES_PREFIX) ? key.slice(BYTES_PREFIX.length) : undefined;
            if (kept !== undefined && !shown.has(kept)) store.removeItem(key);
          }
        }, undefined);
      },
      reset() {
        Storages.#guarded(() => {
          for (const key of Storages.#keptKeys(store)) store.removeItem(key);
        }, undefined);
      },
      snapshot: () =>
        Storages.#guarded(
          () =>
            Object.fromEntries(
              Storages.#keptKeys(store).flatMap((key) => {
                const value = store.getItem(key);
                return value === null ? [] : [[key, value]];
              }),
            ),
          {},
        ),
      restore: (snapshot) =>
        Storages.#guarded(() => {
          for (const key of Storages.#keptKeys(store)) store.removeItem(key);
          for (const [key, value] of Object.entries(snapshot)) store.setItem(key, value);
          return true;
        }, false),
    };
  }

  static #openDocumentOf(value: string | null): OpenDocument | undefined {
    if (value === null) return undefined;
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== "object" || parsed === null) return undefined;
    const { kind, name, text } = parsed as Record<string, unknown>;
    if (kind === "example") return { kind };
    if (kind !== "board" || typeof text !== "string") return undefined;
    return { kind, text, ...(typeof name === "string" ? { name } : {}) };
  }

  /** What an editor kept by its keys; nothing for a value another program left there. */
  static #editorStateOf(value: string | null): Record<string, unknown> {
    if (value === null) return {};
    try {
      const parsed: unknown = JSON.parse(value);
      const isRecord = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed);
      return isRecord ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  /**
   * Which document is open, kept under one key of its own beside the example's, and under a
   * second one what its editor keeps of it.
   */
  open(): OpenStorage {
    const { store } = this;
    const editorState = (): Record<string, unknown> =>
      Storages.#editorStateOf(store.getItem(STATE_KEY));
    return {
      state: (key) =>
        Storages.#guarded(() => {
          const kept = editorState();
          return Object.hasOwn(kept, key) ? kept[key] : undefined;
        }, undefined),
      keepState: (key, value) =>
        Storages.#guarded(() => {
          store.setItem(STATE_KEY, JSON.stringify({ ...editorState(), [key]: value }));
          return true;
        }, false),
      forgetState: () =>
        Storages.#guarded(() => {
          store.removeItem(STATE_KEY);
          return true;
        }, false),
      read: () =>
        Storages.#guarded(() => Storages.#openDocumentOf(store.getItem(OPEN_KEY)), undefined),
      keep: (document) =>
        Storages.#guarded(() => {
          store.setItem(OPEN_KEY, JSON.stringify(document));
          return true;
        }, false),
      forget: () =>
        Storages.#guarded(() => {
          store.removeItem(OPEN_KEY);
          return true;
        }, false),
    };
  }
}
