/**
 * What the server asks of a backend, the place that keeps the files (server.ts serves it).
 */
import type { DropReason, FileMove } from "./port.js";

/**
 * A rejection of `BackendText.write` that says why the place took nothing, so that the page can
 * say it in words: `too-large` for a text larger than the place takes.
 */
export class WriteRefusal extends Error {
  readonly reason: DropReason;

  constructor(reason: DropReason, message = `the write was refused (${reason})`) {
    super(message);
    this.name = "WriteRefusal";
    this.reason = reason;
  }
}

/** one text file as the place that keeps it has it */
export interface BackendText {
  readonly readOnly: boolean;
  text(): string;
  /**
   * Resolves true when the place took the write. Resolves false when the place has another text
   * than `base`, a change nobody was told of that the write would replace: the page is told
   * `crossed`. Rejects when the place took nothing for another reason: with a `WriteRefusal`
   * where it can say which, and any other rejection or throw is `refused`, a write the place did
   * not take without saying why. In each of these the server sends the page the text again where
   * it does not have it, and says once why its edit is not in the place. Never called on a
   * read-only text, and never before the write before it settled: a place gets the page's writes
   * one at a time, in the page's order.
   *
   * `base` is the text the write was made on: what `text()` answered or `onChange` told last,
   * whichever the server heard later.
   */
  write(text: string, base: string): Promise<boolean>;
  /**
   * Every change `write` did not make, the text of a file that is back after it went among
   * them, and never the echo of a write: each call is a new version of the text for the page,
   * and what the page wrote on the version before is dropped.
   */
  onChange(listener: (text: string) => void): () => void;
  /** the file went away; the text stays open, and `onChange` says when the file is back */
  onGone(listener: () => void): () => void;
  /** after the last write settled, also when the page went in the middle of one */
  close(): void;
}

/**
 * What an extension host, a plugin worker or a server implements: the files, with its own API.
 * Every path it is handed went through `repoPath`, and all but `showFile`'s through the host's
 * rule as well: `openText` gets models only, `readBytes` and `createFile` pictures only.
 */
export interface FilesBackend {
  /** every path the place has for a board; the page is told those the rule lets it reach */
  list(): readonly string[];
  onListChanged(listener: () => void): () => void;
  /** rejects for a file that is not there or is no text; the page is told the message */
  openText(path: string): Promise<BackendText>;
  /**
   * Undefined where there is no such file; a rejection is told the page as a failure. At most
   * `READS_AT_ONCE` calls are on their way at one time, and never two for one path unless the
   * place said in between that the path's bytes changed.
   */
  readBytes(path: string): Promise<{ bytes: Uint8Array; mime: string } | undefined>;
  /**
   * Stores a NEW file, always `assets/<name>`, and rejects when the path is in use. One call at
   * a time: the next comes when this one settled.
   */
  createFile(path: string, bytes: Uint8Array, mime: string): Promise<void>;
  /**
   * Shows the file at `path` in an editor of the place's own, as the place opens any file, and
   * resolves once it is shown. The page gets nothing of the file. The path is any path inside
   * the root and outside its dot folders, whatever the host's rule says of it: a file no board
   * shows is what a page asks to have shown. What a path's text cannot say is the backend's to
   * check, as for a text: that there is such a file, and that no link is on the way to it. A
   * rejection is told the page as a failure, with the message. One call at a time. Absent where
   * the place has no editor to show a file in: the page is told so in the welcome and offers no
   * way to ask.
   */
  showFile?: ((path: string) => Promise<void>) | undefined;
  /**
   * Bytes that are new: a file that was created, changed, went or came. Told before the page
   * can ask for them again: a read that was on its way when this came is not joined by a later
   * one.
   */
  onBytesChanged(listener: (paths: readonly string[]) => void): () => void;
  /**
   * Files that have a new path, one move per file: a moved folder is told as the moves of the
   * files in it, in one call. The page is told the moves whose two paths the rule lets a board
   * reach. Tell a move before the old path's text says that its file is gone: a reader that
   * follows the move is then on the new path before it could show that.
   */
  onMoved(listener: (moves: readonly FileMove[]) => void): () => void;
}
