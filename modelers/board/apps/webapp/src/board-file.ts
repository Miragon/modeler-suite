/**
 * The board file as the web app opens and downloads it: the one file of a board that has no
 * repository behind it, and the example's board on its way to a disk.
 */
import { isNodeAttrs, parseBoardText } from "@miragon/board-schema-model";

export const BOARD_SUFFIX = ".board";
const UNTITLED = "untitled";

/**
 * A board file the web app opens or downloads.
 */
export class BoardFile {
  /** `text` is the file's text, whatever it holds */
  constructor(private readonly text: string) {}

  /** The name of a download: the opened file's own, ending as a board file does. */
  static downloadName(name: string | undefined): string {
    // A browser hands in a bare name. A folder in front of it would be taken for part of the name.
    const bare = (name ?? "").replace(/^.*[\\/]/, "").trim();
    const stem = bare.toLowerCase().endsWith(BOARD_SUFFIX)
      ? bare.slice(0, bare.length - BOARD_SUFFIX.length)
      : bare;
    return `${stem === "" ? UNTITLED : stem}${BOARD_SUFFIX}`;
  }

  static #asSentence(reason: string): string {
    return `${reason.charAt(0).toUpperCase()}${reason.slice(1)}${reason.endsWith(".") ? "" : "."}`;
  }

  /** What the page says of a file that is no board: what happened, the reader's reason, what to do. */
  static unreadableFile(name: string, reason: string): string {
    return `Couldn't read “${name}”. ${BoardFile.#asSentence(reason)} Check that it is a ${BOARD_SUFFIX} file.`;
  }

  /** A file's text as a board text, or the reader's reason why it is none. */
  textOf(): BoardFileText {
    const { text } = this;
    const parsed = parseBoardText(text);
    return parsed.ok ? { ok: true, text } : { ok: false, reason: parsed.reason };
  }

  /** Whether a board text has no element: nothing a person would miss. A text that is no board has. */
  holdsNothing(): boolean {
    const parsed = parseBoardText(this.text);
    return parsed.ok && Object.keys(parsed.snapshot.elements).length === 0;
  }

  /** Whether a board shows a file of its repository: a model or a picture. */
  namesFiles(): boolean {
    const parsed = parseBoardText(this.text);
    if (!parsed.ok) return false;
    return Object.values(parsed.snapshot.elements).some(
      (attrs) => isNodeAttrs(attrs) && typeof attrs.file === "string" && attrs.file !== "",
    );
  }

  /**
   * The files the image nodes of a board text show, or undefined for a text that is no board: what
   * is not known to be without a node is not forgotten.
   */
  pictures(): ReadonlySet<string> | undefined {
    const parsed = parseBoardText(this.text);
    if (!parsed.ok) return undefined;
    const shown = new Set<string>();
    for (const attrs of Object.values(parsed.snapshot.elements)) {
      if (isNodeAttrs(attrs) && attrs.type === "image" && typeof attrs.file === "string") {
        shown.add(attrs.file);
      }
    }
    return shown;
  }

  /** Hands the text to the browser as a download of that name. */
  static downloadText(page: Document, text: string, fileName: string): void {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const anchor = page.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  }
}

export type BoardFileText = { ok: true; text: string } | { ok: false; reason: string };
