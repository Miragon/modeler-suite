import type { BackendText, FilesBackend, MemoryBackend } from "@miragon/board-files";
import type { AppStorage } from "./storage.js";

/**
 * The repository in memory, its writes kept in the browser as well.
 */
export class KeepingBackend implements FilesBackend {
  readonly #memory: MemoryBackend;
  readonly #kept: AppStorage;
  readonly #saved: (taken: boolean) => void;

  /** The repository in memory, with every write that it took kept in the browser as well. */
  constructor(memory: MemoryBackend, kept: AppStorage, saved: (taken: boolean) => void) {
    this.#memory = memory;
    this.#kept = kept;
    this.#saved = saved;
  }

  #keepingText(path: string, text: BackendText): BackendText {
    const memory = this.#memory;
    const kept = this.#kept;
    const saved = this.#saved;
    return {
      get readOnly() {
        return text.readOnly;
      },
      text: () => text.text(),
      async write(next, base) {
        const written = await text.write(next, base);
        // The backend logs every text it took, for tests. Nothing reads the log here, and a page
        // that stays open would hold every version of every model.
        memory.writes.length = 0;
        if (written) saved(kept.keepText(path, next));
        return written;
      },
      onChange: (listener) => text.onChange(listener),
      onGone: (listener) => text.onGone(listener),
      close: () => text.close(),
    };
  }

  readonly list: FilesBackend["list"] = () => this.#memory.list();

  readonly onListChanged: FilesBackend["onListChanged"] = (listener) =>
    this.#memory.onListChanged(listener);

  readonly openText: FilesBackend["openText"] = async (path) =>
    this.#keepingText(path, await this.#memory.openText(path));

  readonly readBytes: FilesBackend["readBytes"] = (path) => this.#memory.readBytes(path);

  readonly createFile: FilesBackend["createFile"] = async (path, bytes, mime) => {
    await this.#memory.createFile(path, bytes, mime);
    this.#saved(this.#kept.keepBytes(path, bytes, mime));
  };

  readonly onBytesChanged: FilesBackend["onBytesChanged"] = (listener) =>
    this.#memory.onBytesChanged(listener);

  readonly onMoved: FilesBackend["onMoved"] = (listener) => this.#memory.onMoved(listener);
}
