/**
 * The pictures of a repository: read as bytes, and a new one stored under `assets/`. Through
 * `workspace.fs` alone, so that a remote window keeps its files.
 */
import { NEW_FILE_LIMIT_BYTES } from "@miragon/board-files";

import { RepositoryRoot } from "./root.js";
import {
  DIRECTORY,
  FILE,
  SYMBOLIC_LINK,
  type BoardUriLike,
  type BoardVsCodeLike,
  type FileStatLike,
} from "./vscode-like.js";

/** the largest picture a board reads: its own limit for a picture, which is also a new file's */
export const BYTES_LIMIT_BYTES = NEW_FILE_LIMIT_BYTES;

type BytesVsCodeLike<Uri extends BoardUriLike> = Pick<BoardVsCodeLike<Uri>, "Uri"> & {
  readonly workspace: { readonly fs: BoardVsCodeLike<Uri>["workspace"]["fs"] };
};

/** by the end of the name, as the board's rule of what a picture is reads it */
const MIME_BY_SUFFIX: ReadonlyArray<readonly [suffix: string, mime: string]> = [
  [".avif", "image/avif"],
  [".gif", "image/gif"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".webp", "image/webp"],
];

/**
 * The bytes of a picture: read from VS Code's file system, and a new one written.
 */
export class PictureBytes<Uri extends BoardUriLike> {
  constructor(
    private readonly vscode: BytesVsCodeLike<Uri>,
    private readonly root: Uri,
  ) {}

  static mimeOf(path: string): string {
    const name = path.toLowerCase();
    return MIME_BY_SUFFIX.find(([suffix]) => name.endsWith(suffix))?.[1] ?? "";
  }

  /** what is at `uri`, undefined for nothing */
  static #statOf<Uri extends BoardUriLike>(
    vscode: BytesVsCodeLike<Uri>,
    uri: Uri,
  ): Promise<FileStatLike | undefined> {
    return Promise.resolve(vscode.workspace.fs.stat(uri)).catch(() => undefined);
  }

  static #megabytes(bytes: number): number {
    return bytes / 1024 / 1024;
  }

  /**
   * The bytes of the picture at `path`, undefined where there is no such file. Rejects, with a
   * message the page is told, for a link, for a file behind a linked folder and for a file above
   * the limit: none of them is read.
   */
  async read(path: string): Promise<{ bytes: Uint8Array; mime: string } | undefined> {
    const { vscode, root } = this;
    const uri = new RepositoryRoot(root).fileAt(vscode, path);
    if (await RepositoryRoot.behindLink(vscode, uri, path)) {
      throw new Error(`${path} is behind a link, and a board reads no link`);
    }
    const stat = await PictureBytes.#statOf(vscode, uri);
    if (!stat) return undefined;
    if ((stat.type & SYMBOLIC_LINK) !== 0) {
      throw new Error(`${path} is a link, and a board reads no link`);
    }
    if ((stat.type & FILE) === 0) return undefined;
    if (stat.size > BYTES_LIMIT_BYTES) {
      throw new Error(`${path} is larger than ${PictureBytes.#megabytes(BYTES_LIMIT_BYTES)} MiB`);
    }
    return { bytes: await vscode.workspace.fs.readFile(uri), mime: PictureBytes.mimeOf(path) };
  }

  /**
   * Stores a NEW file at `path`, which the server took as `assets/<name>`. It looks first and
   * never replaces a file, and it does not write through an `assets` that is a link, which could
   * lead out of the repository. `workspace.fs` has no write that only makes a file: a file another
   * program makes between the look and the write is replaced.
   */
  async create(path: string, bytes: Uint8Array): Promise<void> {
    const { vscode, root } = this;
    const folder = new RepositoryRoot(root).fileAt(vscode, "assets");
    const folderStat = await PictureBytes.#statOf(vscode, folder);
    if (folderStat && (folderStat.type & SYMBOLIC_LINK) !== 0) {
      throw new Error("assets is a link, and a board stores nothing through a link");
    }
    if (folderStat && (folderStat.type & DIRECTORY) === 0) {
      throw new Error("assets is a file, so a new picture has no folder");
    }
    const uri = new RepositoryRoot(root).fileAt(vscode, path);
    if (await PictureBytes.#statOf(vscode, uri)) throw new Error(`${path} exists already`);
    if (!folderStat) await vscode.workspace.fs.createDirectory(folder);
    await vscode.workspace.fs.writeFile(uri, bytes);
  }
}
