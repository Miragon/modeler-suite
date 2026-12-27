/**
 * The files of a VS Code workspace as the board's files server asks for them. The backend is
 * made for one board file, in the call that opens its editor: the repository root is looked for
 * after that, and until it is found the list is empty and every request waits for it.
 *
 * A file a person renames or moves in VS Code is told as a move, a file another program moves as
 * one that went and one that came. A file no editor of the board shows is shown in VS Code's
 * own. And the backend keeps which documents its page wrote, for the setting that saves them
 * with the board.
 */
import type { BackendText, FileMove, FilesBackend } from "@miragon/board-files";
import { suffixRule } from "@miragon/board-files";

import { PictureBytes } from "./bytes.js";
import { type DocumentText, DocumentTexts } from "./documents.js";
import {
  type FileEvent,
  type FileIndex,
  FileIndexes,
  type IndexPool,
  type IndexSuffixes,
} from "./file-index.js";
import { RepositoryRoot } from "./root.js";
import { FileShowing } from "./show.js";
import type { BoardUriLike, BoardVsCodeLike, SavableDocumentLike } from "./vscode-like.js";
import { DocumentWrites, type WrittenDocuments } from "./written.js";

/** shown by a node behind "This file could not be opened.", and by the board's notice for a picture */
export const NO_ROOT = "this board is in no repository and in no open folder, so it has no files";

export interface VsCodeBackendOptions<Uri> {
  /** the board file: the root of every path is its repository's */
  readonly board: Uri;
  /** what a board lists: the suffixes of the editors it has, and of the pictures it draws */
  readonly suffixes: IndexSuffixes;
  /** the extension's indexes, one per root for every board of it; without, one of its own */
  readonly indexes?: IndexPool<Uri> | undefined;
  /**
   * The extension's record of the documents its boards' pages wrote, which outlives this
   * backend: a board that is closed and opened again still knows its models. Without, one of
   * the backend's own, which ends with it.
   */
  readonly written?: WrittenDocuments | undefined;
}

export interface VsCodeBackend extends FilesBackend {
  /** VS Code has an editor for every file: a board may ask to have one shown */
  showFile(path: string): Promise<void>;
  /** settles once the root was looked for and, where there is one, its files were searched */
  ready(): Promise<void>;
  /**
   * The documents this board's pages wrote that are unsaved now: the models this board made
   * dirty. A document that was clean since is none of them, whatever changed it afterwards: one
   * a person saved, reverted, threw away or took back to the saved text.
   */
  unsaved(): SavableDocumentLike[];
  /**
   * Ends what the backend listens to. A text stays as it is until the server closed it, which it
   * does after the text's last write: an edit that reached the host lands though its panel went.
   */
  dispose(): void;
}

/** the root of the moment and its index */
interface Rooted<Uri> {
  readonly root: Uri;
  readonly index: FileIndex;
  release(): void;
}

const NONE: readonly string[] = Object.freeze([]);
/**
 * The files of a board as VS Code keeps them, behind the files server.
 */
export class VsCodeFilesBackend<Uri extends BoardUriLike> implements VsCodeBackend {
  readonly #vscode: BoardVsCodeLike<Uri>;
  readonly #options: VsCodeBackendOptions<Uri>;
  readonly #pool: IndexPool<Uri>;
  readonly #rule: ReturnType<typeof suffixRule>;
  readonly #listListeners = new Set<() => void>();
  readonly #bytesListeners = new Set<(paths: readonly string[]) => void>();
  readonly #moveListeners = new Set<(moves: readonly FileMove[]) => void>();
  readonly #written: WrittenDocuments;
  /** the open texts by path: one per page that has the path open */
  readonly #texts = new Map<string, Set<DocumentText<Uri>>>();
  #rooted: Rooted<Uri> | undefined;
  #lookups = 0;
  #disposed = false;
  #looking: Promise<void>;
  readonly #folders: { dispose(): void };
  /** the last file that was asked to be shown, once VS Code is done with it */
  #shown: Promise<unknown> = Promise.resolve();

  static #keyOf(uri: BoardUriLike | undefined): string {
    return uri?.toString() ?? "";
  }

  constructor(vscode: BoardVsCodeLike<Uri>, options: VsCodeBackendOptions<Uri>) {
    this.#vscode = vscode;
    this.#options = options;
    this.#pool = options.indexes ?? FileIndexes.pool(vscode, options.suffixes);
    this.#rule = suffixRule(options.suffixes);
    this.#written = options.written ?? new DocumentWrites(vscode).create();
    this.#looking = this.#lookUp();
    // A board with no `.git` above it has the folder VS Code has open for its root, and that may
    // come or go while the board is open.
    this.#folders = vscode.workspace.onDidChangeWorkspaceFolders(() => {
      this.#looking = this.#lookUp();
    });
  }

  readonly #wrote = (document: Parameters<WrittenDocuments["wrote"]>[1]): void =>
    this.#written.wrote(this.#options.board, document);

  readonly #tellList = (): void => {
    for (const listener of [...this.#listListeners]) listener();
  };

  readonly #onFile = (path: string, event: FileEvent): void => {
    for (const text of [...(this.#texts.get(path) ?? [])]) text.file(event);
    if (!this.#rule.picture(path)) return;
    for (const listener of [...this.#bytesListeners]) listener([path]);
  };

  readonly #tellMoved = (moves: readonly FileMove[]): void => {
    for (const listener of [...this.#moveListeners]) listener(moves);
  };

  /** the root is another one, or none: every path names another file from now on */
  #settle(root: Uri | undefined): void {
    const vscode = this.#vscode;
    if (VsCodeFilesBackend.#keyOf(root) === VsCodeFilesBackend.#keyOf(this.#rooted?.root)) return;
    const before = this.#rooted?.index.list() ?? NONE;
    this.#rooted?.release();
    this.#rooted = undefined;
    if (root) {
      const { index, release } = this.#pool.acquire(root);
      const stops = [
        index.onListChanged(this.#tellList),
        index.onFile(this.#onFile),
        index.onMoved(this.#tellMoved),
      ];
      this.#rooted = {
        root,
        index,
        release() {
          for (const stop of stops) stop();
          release();
        },
      };
    }
    for (const [path, readers] of this.#texts) {
      for (const text of [...readers])
        text.moved(root ? new RepositoryRoot(root).fileAt(vscode, path) : undefined);
    }
    // An index that still searches tells the list itself when it has one.
    const now = this.#rooted?.index.list() ?? NONE;
    if (now.length !== before.length || now.some((path, at) => path !== before[at])) {
      this.#tellList();
    }
  }

  #lookUp(): Promise<void> {
    const mine = ++this.#lookups;
    const take = (root: Uri | undefined): void => {
      if (mine === this.#lookups && !this.#disposed) this.#settle(root);
    };
    return RepositoryRoot.find(this.#vscode, this.#options.board).then(take, () => take(undefined));
  }

  async #show(path: string): Promise<void> {
    await this.#looking;
    if (!this.#rooted) throw new Error(NO_ROOT);
    await new FileShowing(this.#vscode, this.#rooted.root).show(path);
  }

  readonly list: VsCodeBackend["list"] = () => this.#rooted?.index.list() ?? NONE;

  readonly onListChanged: VsCodeBackend["onListChanged"] = (listener) => {
    this.#listListeners.add(listener);
    return () => void this.#listListeners.delete(listener);
  };

  readonly openText: VsCodeBackend["openText"] = async (path) => {
    const vscode = this.#vscode;
    await this.#looking;
    const at = this.#rooted?.root;
    if (!at) throw new Error(NO_ROOT);
    const text = await new DocumentTexts(vscode, path).open(
      new RepositoryRoot(at).fileAt(vscode, path),
      this.#wrote,
    );
    const now = this.#rooted?.root;
    // the root changed while the file was read: the text follows it like every other
    if (VsCodeFilesBackend.#keyOf(now) !== VsCodeFilesBackend.#keyOf(at))
      text.moved(now ? new RepositoryRoot(now).fileAt(vscode, path) : undefined);
    return VsCodeFilesBackend.#reader(this.#texts, path, text);
  };

  readonly readBytes: VsCodeBackend["readBytes"] = async (path) => {
    await this.#looking;
    return this.#rooted ? new PictureBytes(this.#vscode, this.#rooted.root).read(path) : undefined;
  };

  readonly createFile: VsCodeBackend["createFile"] = async (path, bytes) => {
    await this.#looking;
    const at = this.#rooted;
    if (!at) throw new Error(NO_ROOT);
    await new PictureBytes(this.#vscode, at.root).create(path, bytes);
    // listed and told at once: the watcher's word of the new file comes later, if at all
    at.index.created(path);
  };

  readonly showFile: VsCodeBackend["showFile"] = (path) => {
    // One at a time, whoever asks: VS Code opens each file in the editor group that has the
    // focus, and two at once would race for it.
    const showing = this.#shown.then(() => this.#show(path));
    this.#shown = showing.catch(() => undefined);
    return showing;
  };

  readonly onBytesChanged: VsCodeBackend["onBytesChanged"] = (listener) => {
    this.#bytesListeners.add(listener);
    return () => void this.#bytesListeners.delete(listener);
  };

  readonly onMoved: VsCodeBackend["onMoved"] = (listener) => {
    this.#moveListeners.add(listener);
    return () => void this.#moveListeners.delete(listener);
  };

  readonly ready: VsCodeBackend["ready"] = async () => {
    await this.#looking;
    await this.#rooted?.index.searched;
  };

  readonly unsaved: VsCodeBackend["unsaved"] = () => this.#written.unsaved(this.#options.board);

  readonly dispose: VsCodeBackend["dispose"] = () => {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#folders.dispose();
    this.#rooted?.release();
    this.#rooted = undefined;
    if (!this.#options.indexes) this.#pool.dispose();
    if (!this.#options.written) this.#written.dispose();
    this.#listListeners.clear();
    this.#bytesListeners.clear();
    this.#moveListeners.clear();
  };

  /** a text as the files server reads it: one of the open texts of its path until it is closed */
  static #reader<Uri>(
    texts: Map<string, Set<DocumentText<Uri>>>,
    path: string,
    text: DocumentText<Uri>,
  ): BackendText {
    const readers = texts.get(path) ?? new Set();
    readers.add(text);
    texts.set(path, readers);
    return {
      readOnly: text.readOnly,
      text: () => text.text(),
      write: (next, base) => text.write(next, base),
      onChange: (listener) => text.onChange(listener),
      onGone: (listener) => text.onGone(listener),
      close() {
        readers.delete(text);
        if (readers.size === 0 && texts.get(path) === readers) texts.delete(path);
        text.close();
      },
    };
  }
}
