/**
 * The files of one repository root that a board lists: its models, wherever they are, and the
 * pictures under `assets/`. One search when it starts, then a watcher on everything below the
 * root, VS Code's own file events for what a person does in the Explorer, and a search again
 * whenever those cannot say what changed. Kept in memory, so that the list is at hand whenever
 * a page asks. After Wardley Maps' `WorkspaceMaps`, the suite's first such index.
 *
 * The watcher is on every entry and not on the files a board lists, because of what VS Code
 * names (seen in VS Code 1.146 and 1.96 on Linux): a folder that another program removes or
 * moves is one word, the folder's, and none for its files, and a watcher whose glob matches
 * files alone hears nothing of it.
 */
import { repoPath, suffixRule, type FileMove } from "@miragon/board-files";
import type { DisposableLike } from "@miragon/modeler-shell/vscode/extension";

import { RepositoryRoot } from "./root.js";
import {
  DIRECTORY,
  type BoardUriLike,
  type BoardVsCodeLike,
  type FileWatcherLike,
  type RelativePatternLike,
} from "./vscode-like.js";

/** a burst of file events (a checkout, a moved folder) tells the list's listeners once */
export const LIST_REST_MS = 100;

/**
 * How many new entries of one burst are asked what they are. Beyond that a search answers for
 * all of them: a build that writes a thousand files costs one search and no thousand questions.
 */
export const FOLDER_LOOKS = 8;

/**
 * How long the index remembers which files a watcher's word took off the list. VS Code moves
 * the entries of one drag one after the other and says that a person renamed them after the
 * last, so the watcher may name an earlier entry as gone before that (seen in VS Code 1.146 and
 * 1.96 for the first of two files dragged in the Explorer, the watcher 2 and 12 ms ahead).
 * Within this time such an entry is still a move.
 */
export const MOVE_MEMORY_MS = 5_000;

/**
 * Left out of the search and of the list. `findFiles` reads no `.gitignore`, and the models of
 * an installed package are no models of the repository.
 */
const NOT_SEARCHED = "**/node_modules/**";

export type FileEvent = "created" | "changed" | "deleted";

export interface IndexSuffixes {
  /** with the dot, as the suffix table has them */
  readonly models: readonly string[];
  readonly pictures: readonly string[];
}

export interface FileIndex {
  /** sorted, and the same array until the list changes */
  list(): readonly string[];
  /** rested: once for a burst of changes */
  onListChanged(listener: () => void): () => void;
  /**
   * A file below the root came, changed or went, told at once and by its path from the root:
   * every listed file, and a file outside the list that a board may still show (a model in
   * `node_modules`), where the watcher names the file itself.
   */
  onFile(listener: (path: string, event: FileEvent) => void): () => void;
  /**
   * Files a person renamed or moved in VS Code, one move per file and by their paths from the
   * root: every listed file at or below what was renamed, and a renamed file itself where its
   * name is one a board shows. The moves of one gesture are one call, made before `onFile` says
   * of any old path that its file went. A file that left the root, and one another program
   * moved, is in no move: it went, and maybe one came.
   */
  onMoved(listener: (moves: readonly FileMove[]) => void): () => void;
  /** a file this host made itself: listed without waiting for the watcher's word */
  created(path: string): void;
  /** settles with the first search, whether it found the files or failed */
  readonly searched: Promise<void>;
  dispose(): void;
}

type IndexVsCodeLike<Uri extends BoardUriLike> = Pick<
  BoardVsCodeLike<Uri>,
  "RelativePattern" | "Uri"
> & {
  readonly workspace: Pick<
    BoardVsCodeLike<Uri>["workspace"],
    | "findFiles"
    | "createFileSystemWatcher"
    | "onDidCreateFiles"
    | "onDidDeleteFiles"
    | "onDidRenameFiles"
    | "onDidChangeWorkspaceFolders"
  > & { readonly fs: Pick<BoardVsCodeLike<Uri>["workspace"]["fs"], "stat"> };
};

/** what an event does to the list; true when the list is another one after it */
type Change = (paths: Set<string>) => boolean;

/**
 * The paths of a repository's files a board may show, kept up to date from VS Code's watchers.
 */
export class FileIndexes<Uri extends BoardUriLike> implements FileIndex {
  /** the glob of every file that ends in one of the suffixes, at any depth */
  static #globOf(suffixes: readonly string[]): string {
    const ends = suffixes.map((suffix) => suffix.replace(/^\./, ""));
    return ends.length === 1 ? `**/*.${ends[0]}` : `**/*.{${ends.join(",")}}`;
  }

  static #atOrBelow(path: string, folder: string): boolean {
    return folder === "" || path === folder || path.startsWith(`${folder}/`);
  }

  static #add(found: readonly string[]): Change {
    return (paths) => {
      const before = paths.size;
      for (const path of found) paths.add(path);
      return paths.size > before;
    };
  }

  static #removeBelow(folder: string): Change {
    return (paths) => {
      const below = [...paths].filter((path) => FileIndexes.#atOrBelow(path, folder));
      for (const path of below) paths.delete(path);
      return below.length > 0;
    };
  }

  /**
   * The path of a file or folder VS Code names, from the root: `""` for the root itself and for a
   * folder above it, undefined for what lies beside the root.
   */
  static #placeOf(root: BoardUriLike, uri: BoardUriLike): string | undefined {
    const below = new RepositoryRoot(root).pathBelow(uri);
    if (below !== undefined) return below;
    return root.path === uri.path || new RepositoryRoot(uri).pathBelow(root) !== undefined
      ? ""
      : undefined;
  }

  /**
   * The new entries of a burst, once it rests: where a folder is among them, `search` runs. A
   * folder that arrives whole names none of its files, and one that is filled right after it was
   * made may hold a file VS Code looked for too late. A file costs one question and no search.
   */
  static #folderLooks<Uri extends BoardUriLike>(
    vscode: IndexVsCodeLike<Uri>,
    root: Uri,
    restMs: number,
    search: () => void,
  ): { look(path: string): void; dispose(): void } {
    let unknown = new Set<string>();
    let rest: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;
    const isFolder = (path: string): Promise<boolean> =>
      Promise.resolve(vscode.workspace.fs.stat(new RepositoryRoot(root).fileAt(vscode, path))).then(
        (stat) => (stat.type & DIRECTORY) !== 0,
        () => false,
      );
    async function lookAtAll(): Promise<void> {
      const asked = [...unknown];
      unknown = new Set();
      const folders =
        asked.length > FOLDER_LOOKS || (await Promise.all(asked.map(isFolder))).some(Boolean);
      if (folders && !disposed) search();
    }
    return {
      look(path) {
        unknown.add(path);
        clearTimeout(rest);
        rest = setTimeout(() => void lookAtAll(), restMs);
      },
      dispose() {
        disposed = true;
        clearTimeout(rest);
      },
    };
  }

  /**
   * What the watcher's word took off the list a moment ago, by the path it named: kept for
   * `MOVE_MEMORY_MS` and handed out once, to the rename event that names the same path.
   */
  static #watcherMemory(): Pick<Listing, "remember" | "recall"> & { dispose(): void } {
    const lately = new Map<
      string,
      { files: readonly string[]; forget: ReturnType<typeof setTimeout> }
    >();
    let disposed = false;
    const recall = (path: string): readonly string[] => {
      const found = lately.get(path);
      if (!found) return [];
      clearTimeout(found.forget);
      lately.delete(path);
      return found.files;
    };
    return {
      recall,
      remember(path, files) {
        recall(path);
        if (files.length === 0 || disposed) return;
        lately.set(path, { files, forget: setTimeout(() => lately.delete(path), MOVE_MEMORY_MS) });
      },
      dispose() {
        disposed = true;
        for (const path of [...lately.keys()]) recall(path);
      },
    };
  }

  /**
   * What the watcher names, for whatever program changed the disk. It names a file, and for a
   * folder that went or came it names the folder alone.
   */
  static #watching<Uri extends BoardUriLike>(
    vscode: IndexVsCodeLike<Uri>,
    root: Uri,
    listing: Listing,
  ): DisposableLike[] {
    const watcher: FileWatcherLike<Uri> = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(root, "**/*"),
    );
    return [
      watcher,
      watcher.onDidCreate((uri) => {
        const path = new RepositoryRoot(root).pathBelow(uri);
        if (path === undefined) return;
        if (listing.listable(path)) listing.arrive([path]);
        else if (listing.followed(path)) listing.tell(path, "created");
        else listing.look(path);
      }),
      watcher.onDidChange((uri) => {
        const path = new RepositoryRoot(root).pathBelow(uri);
        if (path === undefined || !listing.followed(path)) return;
        // The first word of a new file may be a change: VS Code missed the moment it was made,
        // in a folder that was itself new.
        if (listing.listable(path) && !listing.listed(path)) listing.arrive([path]);
        else listing.tell(path, "changed");
      }),
      watcher.onDidDelete((uri) => {
        const path = new RepositoryRoot(root).pathBelow(uri);
        if (path === undefined) return;
        // A folder that went is one word for every file in it.
        const left = listing.leave(path);
        // VS Code may still say that a person renamed it: then these files moved
        listing.remember(path, left);
        if (listing.followed(path) && !left.includes(path)) listing.tell(path, "deleted");
      }),
    ];
  }

  /**
   * The files that moved with one renamed entry, by their paths from the root. VS Code names a
   * renamed folder alone: its files are the listed ones below it, each at the same place below
   * the new name. A file the list does not hold (a model in `node_modules`, a picture outside
   * `assets/`) is followed where VS Code names the file itself and its name is one a board shows.
   * Where the watcher named the entry as gone before VS Code said that a person renamed it, its
   * files are the ones that word took off the list. Nothing moved for what left the root or came
   * from outside it.
   */
  static #movesOf<Uri extends BoardUriLike>(
    root: Uri,
    listing: Listing,
    oldUri: Uri,
    newUri: Uri,
  ): FileMove[] {
    const from = new RepositoryRoot(root).pathBelow(oldUri);
    const to = new RepositoryRoot(root).pathBelow(newUri);
    if (from === undefined || to === undefined) return [];
    const stillListed = listing.below(from);
    const listed = stillListed.length > 0 ? stillListed : listing.recall(from);
    const files = listed.includes(from) || !listing.named(from) ? listed : [...listed, from];
    return files.map((path) => ({ from: path, to: to + path.slice(from.length) }));
  }

  /**
   * What a person does to files in VS Code itself, told at once and with both ends of a rename,
   * where the watcher's word comes later and names an end alone. A folder that is pasted, moved
   * or deleted is one entry here and names none of the files in it.
   */
  static #gestures<Uri extends BoardUriLike>(
    vscode: IndexVsCodeLike<Uri>,
    root: Uri,
    listing: Listing,
  ): DisposableLike[] {
    return [
      vscode.workspace.onDidCreateFiles(({ files }) => {
        const places = files.flatMap((uri) => new RepositoryRoot(root).pathBelow(uri) ?? []);
        listing.arrive(places);
        // A new folder (a pasted one, say) may hold files that no event names.
        for (const path of places) if (!listing.listable(path)) listing.look(path);
      }),
      vscode.workspace.onDidDeleteFiles(({ files }) => {
        for (const uri of files) {
          const folder = FileIndexes.#placeOf(root, uri);
          if (folder !== undefined) listing.leave(folder);
        }
      }),
      vscode.workspace.onDidRenameFiles(({ files }) => {
        // The moves first, those of one gesture as one word and before any file is told to have
        // gone: whoever follows a move is on the new path before the old one's text says so.
        listing.moved(
          files.flatMap(({ oldUri, newUri }) =>
            FileIndexes.#movesOf(root, listing, oldUri, newUri),
          ),
        );
        let unknown = false;
        for (const { oldUri, newUri } of files) {
          const from = FileIndexes.#placeOf(root, oldUri);
          const to = new RepositoryRoot(root).pathBelow(newUri);
          const moved = from === undefined ? [] : listing.leave(from);
          // What came from outside the root, or got a name a board lists only now, names no file
          // that was listed: only a search says what is there.
          if (moved.length === 0) unknown = true;
          if (to === undefined || from === undefined) continue;
          listing.arrive(moved.map((path) => to + path.slice(from.length)));
        }
        if (unknown) listing.search();
      }),
      // findFiles answers by what VS Code has open: after a change of the folders it may see more
      vscode.workspace.onDidChangeWorkspaceFolders(() => listing.search()),
    ];
  }

  readonly #listListeners = new Set<() => void>();
  readonly #fileListeners = new Set<(path: string, event: FileEvent) => void>();
  readonly #moveListeners = new Set<(moves: readonly FileMove[]) => void>();
  #paths = new Set<string>();
  #listed: readonly string[] | undefined;
  #searches = 0;
  #searchedOnce = false;
  /** the changes made while a search runs, which its result would otherwise undo */
  #duringSearch: Change[] | undefined;
  #rest: ReturnType<typeof setTimeout> | undefined;
  #disposed = false;
  #markSearched: () => void = () => {};
  readonly searched = new Promise<void>((resolve) => (this.#markSearched = resolve));
  readonly #rule: ReturnType<typeof suffixRule>;
  readonly #suffixes: IndexSuffixes;
  readonly #restMs: number;
  readonly #search: () => Promise<void>;
  readonly #lately: Pick<Listing, "remember" | "recall"> & { dispose(): void };
  readonly #folders: { look(path: string): void; dispose(): void };
  readonly #subscriptions: DisposableLike[];

  /** the index of one root: its files a board may show, searched at once */
  private constructor(
    vscode: IndexVsCodeLike<Uri>,
    root: Uri,
    suffixes: IndexSuffixes,
    options: { restMs?: number | undefined },
  ) {
    this.#rule = suffixRule(suffixes);
    this.#suffixes = suffixes;
    this.#restMs = options.restMs ?? LIST_REST_MS;
    const models = new vscode.RelativePattern(root, FileIndexes.#globOf(suffixes.models));
    const pictures = new vscode.RelativePattern(
      root,
      `assets/${FileIndexes.#globOf(suffixes.pictures)}`,
    );
    this.#search = () => this.#searchIn(vscode, root, models, pictures);
    this.#lately = FileIndexes.#watcherMemory();
    this.#folders = FileIndexes.#folderLooks(vscode, root, this.#restMs, () => void this.#search());
    const listing = this.#listing();
    this.#subscriptions = [
      ...FileIndexes.#watching(vscode, root, listing),
      ...FileIndexes.#gestures(vscode, root, listing),
    ];
    void this.#search();
  }

  static create<Uri extends BoardUriLike>(
    vscode: IndexVsCodeLike<Uri>,
    root: Uri,
    suffixes: IndexSuffixes,
    options: { restMs?: number | undefined } = {},
  ): FileIndex {
    return new FileIndexes(vscode, root, suffixes, options);
  }

  /** a file whose changes a text or a picture of a board hears of, listed or not */
  readonly #followed = (path: string): boolean =>
    this.#rule.model(path) || (path.startsWith("assets/") && this.#rule.picture(path));

  /** below a dot folder and below node_modules a board lists nothing */
  static #reached(path: string): boolean {
    return repoPath(path) !== undefined && !path.split("/").includes("node_modules");
  }

  /**
   * The list holds what a search finds. The search's glob reads a suffix by its letters as
   * they are, where the rule of what a board shows ignores their case: `X.OWM` opens for a
   * node that names it and is never listed, or the next search would take it off the list
   * again and tell its node that the file is gone.
   */
  static #asWritten(path: string, ends: readonly string[]): boolean {
    return ends.some((suffix) => path.endsWith(suffix));
  }

  #findable(path: string): boolean {
    const suffixes = this.#suffixes;
    return (
      FileIndexes.#asWritten(path, suffixes.models) ||
      (path.startsWith("assets/") && FileIndexes.#asWritten(path, suffixes.pictures))
    );
  }

  readonly #listable = (path: string): boolean =>
    FileIndexes.#reached(path) && this.#followed(path) && this.#findable(path);

  readonly #tellFile = (path: string, event: FileEvent): void => {
    for (const listener of [...this.#fileListeners]) listener(path, event);
  };

  #tellList(): void {
    this.#listed = undefined;
    clearTimeout(this.#rest);
    this.#rest = setTimeout(() => {
      for (const listener of [...this.#listListeners]) listener();
    }, this.#restMs);
  }

  #apply(change: Change): void {
    this.#duringSearch?.push(change);
    if (change(this.#paths) && this.#searchedOnce) this.#tellList();
  }

  async #searchIn(
    vscode: IndexVsCodeLike<Uri>,
    root: Uri,
    models: RelativePatternLike,
    pictures: RelativePatternLike,
  ): Promise<void> {
    const mine = ++this.#searches;
    this.#duringSearch ??= [];
    const found = await Promise.all([
      vscode.workspace.findFiles(models, NOT_SEARCHED),
      vscode.workspace.findFiles(pictures, NOT_SEARCHED),
    ]).then(
      (results) => results.flat(),
      () => undefined,
    );
    if (mine !== this.#searches || this.#disposed) return;
    const changes = this.#duringSearch ?? [];
    this.#duringSearch = undefined;
    // A failed search leaves the list as it was: an empty one would take every model off the picker.
    if (found) {
      const paths = this.#paths;
      const next = new Set<string>();
      for (const uri of found) {
        const path = new RepositoryRoot(root).pathBelow(uri);
        if (path !== undefined && this.#listable(path)) next.add(path);
      }
      for (const change of changes) change(next);
      const gone = [...paths].filter((path) => !next.has(path));
      const come = [...next].filter((path) => !paths.has(path));
      this.#paths = next;
      // What a search finds changed is told file by file as well: a folder that another program
      // moved or deleted reaches an open text only this way.
      for (const path of gone) this.#tellFile(path, "deleted");
      for (const path of come) if (this.#searchedOnce) this.#tellFile(path, "created");
      if (!this.#searchedOnce || gone.length > 0 || come.length > 0) this.#tellList();
    }
    this.#searchedOnce = true;
    this.#markSearched();
  }

  /** every listed file at or below a folder VS Code deleted or moved away goes, each told */
  readonly #leave = (folder: string): string[] => {
    const below = [...this.#paths].filter((path) => FileIndexes.#atOrBelow(path, folder));
    this.#apply(FileIndexes.#removeBelow(folder));
    for (const path of below) this.#tellFile(path, "deleted");
    return below;
  };

  /** told once: a file this host made is named again by the watcher, later */
  readonly #arrive = (found: readonly string[]): void => {
    const fresh = found.filter((path) => this.#listable(path) && !this.#paths.has(path));
    this.#apply(FileIndexes.#add(fresh));
    for (const path of fresh) this.#tellFile(path, "created");
  };

  #listing(): Listing {
    const lately = this.#lately;
    return {
      listable: this.#listable,
      followed: this.#followed,
      listed: (path) => this.#paths.has(path),
      named: (path) => this.#rule.model(path) || this.#rule.picture(path),
      below: (folder) => [...this.#paths].filter((path) => FileIndexes.#atOrBelow(path, folder)),
      remember: lately.remember,
      recall: lately.recall,
      moved: (moves) => {
        if (moves.length === 0) return;
        for (const listener of [...this.#moveListeners]) listener(moves);
      },
      leave: this.#leave,
      arrive: this.#arrive,
      tell: this.#tellFile,
      // below a dot folder and below node_modules there is nothing to look for
      look: (path) => void (FileIndexes.#reached(path) && this.#folders.look(path)),
      search: () => void this.#search(),
    };
  }

  readonly list = (): readonly string[] =>
    (this.#listed ??= Object.freeze([...this.#paths].sort()));

  readonly onListChanged = (listener: () => void): (() => void) => {
    this.#listListeners.add(listener);
    return () => void this.#listListeners.delete(listener);
  };

  readonly onFile = (listener: (path: string, event: FileEvent) => void): (() => void) => {
    this.#fileListeners.add(listener);
    return () => void this.#fileListeners.delete(listener);
  };

  readonly onMoved = (listener: (moves: readonly FileMove[]) => void): (() => void) => {
    this.#moveListeners.add(listener);
    return () => void this.#moveListeners.delete(listener);
  };

  readonly created = (path: string): void => {
    this.#arrive([path]);
  };

  readonly dispose = (): void => {
    this.#disposed = true;
    clearTimeout(this.#rest);
    this.#lately.dispose();
    this.#folders.dispose();
    for (const subscription of this.#subscriptions.splice(0)) subscription.dispose();
    this.#listListeners.clear();
    this.#fileListeners.clear();
    this.#moveListeners.clear();
  };

  static pool<Uri extends BoardUriLike>(
    vscode: IndexVsCodeLike<Uri>,
    suffixes: IndexSuffixes,
    options: { restMs?: number | undefined } = {},
  ): IndexPool<Uri> {
    const shared = new Map<string, { index: FileIndex; users: number }>();
    return {
      acquire(root) {
        const key = root.toString();
        const entry = shared.get(key) ?? {
          index: FileIndexes.create(vscode, root, suffixes, options),
          users: 0,
        };
        shared.set(key, entry);
        entry.users += 1;
        let released = false;
        return {
          index: entry.index,
          release() {
            if (released) return;
            released = true;
            entry.users -= 1;
            if (entry.users > 0 || shared.get(key) !== entry) return;
            shared.delete(key);
            entry.index.dispose();
          },
        };
      },
      dispose() {
        for (const [, entry] of shared) entry.index.dispose();
        shared.clear();
      },
    };
  }
}

/** what the index does with a file event; the watcher and the gestures of a person call it */
interface Listing {
  listable(path: string): boolean;
  /** a file whose changes a text or a picture of a board hears of, listed or not */
  followed(path: string): boolean;
  listed(path: string): boolean;
  /** a file by its name: one a board shows as a model or as a picture, wherever it lies */
  named(path: string): boolean;
  /** the listed files at or below a folder, or the listed file a path names */
  below(folder: string): string[];
  /** the watcher named `path` as gone, which took `files` off the list */
  remember(path: string, files: readonly string[]): void;
  /** the files the watcher's word of exactly `path` took off the list a moment ago; asked once */
  recall(path: string): readonly string[];
  /** files have a new path; told before `leave` says that the old ones went */
  moved(moves: readonly FileMove[]): void;
  /** every listed file at or below a folder goes, each told; answers which they were */
  leave(folder: string): string[];
  /** the files a board lists among `found` are listed, each told once */
  arrive(found: readonly string[]): void;
  /** a file came, changed or went that the list does not move for */
  tell(path: string, event: FileEvent): void;
  /** a new entry that is no listed file: searched where it turns out to be a folder */
  look(path: string): void;
  search(): void;
}

/** the index of a root, shared by every board of that repository that is open */
export interface IndexPool<Uri> {
  acquire(root: Uri): { readonly index: FileIndex; release(): void };
  dispose(): void;
}
