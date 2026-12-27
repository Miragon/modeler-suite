/**
 * A backend in memory: the web app's example repository, and every test's double. It checks no
 * path: behind `serveFiles` and `connectBackend` every path it sees was checked. It has no
 * editor to show a file in, so it has no `showFile`.
 */
import type { FileMove } from "./port.js";
import type { FilesBackend } from "./backend.js";

/** a text file is its text, any other file its bytes */
export type MemoryFile = string | { bytes: Uint8Array; mime: string };

export interface MemoryBackend extends FilesBackend {
  /** a change from outside: another program, Git, the file's own editor; it makes a file too */
  outside(path: string, text: string): void;
  remove(path: string): void;
  /**
   * The file leaves `from`, whose readers hear that it is gone, and replaces what `to` held.
   * Where `from` is no file, it is a folder: every file below it moves to the same place below
   * `to`, told as one call with a move per file.
   */
  move(from: string, to: string): void;
  textOf(path: string): string | undefined;
  /**
   * Every text a reader wrote, in order: a log for tests. It grows with every write, so whoever
   * keeps a backend for long empties it (`writes.length = 0`).
   */
  readonly writes: Array<{ path: string; text: string }>;
}

/** one open text's ears */
interface TextReader {
  readonly change: Set<(text: string) => void>;
  readonly gone: Set<() => void>;
}

/**
 * The backend of `createMemoryBackend`: the files, and who listens to them.
 */
class InMemoryBackend implements MemoryBackend {
  readonly #store: Map<string, MemoryFile>;
  readonly #listListeners = new Set<() => void>();
  readonly #bytesListeners = new Set<(paths: readonly string[]) => void>();
  readonly #moveListeners = new Set<(moves: readonly FileMove[]) => void>();
  readonly #textReaders = new Map<string, Set<TextReader>>();
  /** the log of the interface, an own field so that a spread of the backend carries it */
  readonly writes: MemoryBackend["writes"] = [];
  #listed: readonly string[] | undefined;

  constructor(files: Record<string, MemoryFile>) {
    this.#store = new Map(Object.entries(files));
  }

  #tellList(): void {
    this.#listed = undefined;
    for (const listener of [...this.#listListeners]) listener();
  }

  #tellChange(path: string, text: string, except?: TextReader): void {
    for (const reader of [...(this.#textReaders.get(path) ?? [])]) {
      if (reader !== except) for (const listener of [...reader.change]) listener(text);
    }
  }

  #tellGone(path: string): void {
    for (const reader of [...(this.#textReaders.get(path) ?? [])]) {
      for (const listener of [...reader.gone]) listener();
    }
  }

  readonly list: MemoryBackend["list"] = () =>
    (this.#listed ??= Object.freeze([...this.#store.keys()].sort()));

  readonly onListChanged: MemoryBackend["onListChanged"] = (listener) => {
    this.#listListeners.add(listener);
    return () => void this.#listListeners.delete(listener);
  };

  readonly openText: MemoryBackend["openText"] = async (path) => {
    const store = this.#store;
    const now = store.get(path);
    if (typeof now !== "string") throw new Error(`${path} is no text file of this repository`);
    const own: TextReader = { change: new Set(), gone: new Set() };
    const readers = this.#textReaders.get(path) ?? new Set();
    readers.add(own);
    this.#textReaders.set(path, readers);
    const { writes } = this;
    const tellChange = (changed: string, text: string, except?: TextReader): void =>
      this.#tellChange(changed, text, except);
    return {
      readOnly: false,
      text: () => {
        const value = store.get(path);
        return typeof value === "string" ? value : "";
      },
      async write(text, base) {
        // gone, or changed since the text this write was made on
        if (store.get(path) !== base) return false;
        store.set(path, text);
        writes.push({ path, text });
        tellChange(path, text, own);
        return true;
      },
      onChange(listener) {
        own.change.add(listener);
        return () => void own.change.delete(listener);
      },
      onGone(listener) {
        own.gone.add(listener);
        return () => void own.gone.delete(listener);
      },
      close: () => void readers.delete(own),
    };
  };

  readonly readBytes: MemoryBackend["readBytes"] = async (path) => {
    const value = this.#store.get(path);
    return value === undefined || typeof value === "string" ? undefined : value;
  };

  readonly createFile: MemoryBackend["createFile"] = async (path, bytes, mime) => {
    const store = this.#store;
    if (store.has(path)) throw new Error(`${path} exists already`);
    store.set(path, { bytes, mime });
    this.#tellList();
    for (const listener of [...this.#bytesListeners]) listener([path]);
  };

  readonly onBytesChanged: MemoryBackend["onBytesChanged"] = (listener) => {
    this.#bytesListeners.add(listener);
    return () => void this.#bytesListeners.delete(listener);
  };

  readonly onMoved: MemoryBackend["onMoved"] = (listener) => {
    this.#moveListeners.add(listener);
    return () => void this.#moveListeners.delete(listener);
  };

  readonly outside: MemoryBackend["outside"] = (path, text) => {
    const store = this.#store;
    const fresh = !store.has(path);
    store.set(path, text);
    if (fresh) this.#tellList();
    this.#tellChange(path, text);
  };

  readonly remove: MemoryBackend["remove"] = (path) => {
    if (!this.#store.delete(path)) return;
    this.#tellList();
    this.#tellGone(path);
  };

  readonly move: MemoryBackend["move"] = (from, to) => {
    const store = this.#store;
    if (from === to) return;
    const below = `${from}/`;
    const moved = store.has(from)
      ? [from]
      : [...store.keys()].filter((path) => path.startsWith(below)).sort();
    const files = moved.flatMap((path) => {
      const value = store.get(path);
      return value === undefined ? [] : [{ from: path, to: to + path.slice(from.length), value }];
    });
    if (files.length === 0) return;
    for (const file of files) store.delete(file.from);
    for (const file of files) store.set(file.to, file.value);
    this.#tellList();
    const moves = files.map((file) => ({ from: file.from, to: file.to }));
    for (const listener of [...this.#moveListeners]) listener(moves);
    // After the move was told: a page hears of the move first, so a reader that follows it is
    // on the new path before it could show that its file is gone.
    for (const file of files) this.#tellGone(file.from);
    for (const file of files) {
      if (typeof file.value === "string") this.#tellChange(file.to, file.value);
    }
    const pictures = files.filter((file) => typeof file.value !== "string");
    if (pictures.length === 0) return;
    const changed = pictures.flatMap((file) => [file.from, file.to]);
    for (const listener of [...this.#bytesListeners]) listener(changed);
  };

  readonly textOf: MemoryBackend["textOf"] = (path) => {
    const value = this.#store.get(path);
    return typeof value === "string" ? value : undefined;
  };
}

export function createMemoryBackend(files: Record<string, MemoryFile>): MemoryBackend {
  return new InMemoryBackend(files);
}
