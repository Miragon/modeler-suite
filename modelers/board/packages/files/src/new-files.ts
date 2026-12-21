/**
 * The new files of one page (server.ts): checked before they may wait, stored one at a time, and
 * what waits held to a limit.
 */
import { isNewAssetPath, NEW_FILE_LIMIT_BYTES, PathCheck } from "./paths.js";
import { fromBase64 } from "./protocol.js";
import { HIDDEN, OUTSIDE, type MessageOf, type NewFile, type Serving } from "./serving.js";

const NO_ASSET = "a new file goes into assets/";
const NO_NAME = "a new file cannot have this name";
const NO_BYTES = "the bytes of the new file are no base64 text";
const TOO_LARGE = `a new file may have up to ${NEW_FILE_LIMIT_BYTES / 1024 / 1024} MiB`;
const BUSY_FILES = "too many new files are waiting to be stored";
/** base64 writes three bytes as four characters */
const BASE64_LIMIT = Math.ceil(NEW_FILE_LIMIT_BYTES / 3) * 4;
/** the base64 text the new files that wait for their turn may hold together: two of the largest */
export const HELD_FILES_LIMIT = 2 * BASE64_LIMIT;

/** what the new files ask of the server they belong to */
interface ServerCalls {
  fail(requestId: number, message: string): void;
  admit(requestId: number): boolean;
  leave(life: number): void;
  reasonOf(error: unknown): string;
  noPicture(path: string): string;
}

export class NewFiles {
  constructor(
    private readonly serving: Serving,
    private readonly server: ServerCalls,
  ) {}

  /** the bytes of a base64 text, undefined for a text that is none */
  static #decoded(base64: string): Uint8Array<ArrayBuffer> | undefined {
    try {
      return fromBase64(base64);
    } catch {
      return undefined;
    }
  }

  async #store(file: NewFile): Promise<void> {
    const { requestId, life } = file;
    // decoded only now: while it waited, the file was held once and not twice
    const bytes = NewFiles.#decoded(file.base64);
    let failure = bytes === undefined ? NO_BYTES : undefined;
    if (bytes !== undefined) {
      try {
        await this.serving.backend.createFile(file.path, bytes, file.mime);
      } catch (error) {
        failure = this.server.reasonOf(error);
      }
    }
    this.server.leave(life);
    if (life !== this.serving.life) return;
    if (failure === undefined) this.serving.channel.post({ type: "board.done", requestId });
    else this.server.fail(requestId, failure);
  }

  /** the new file that waited longest, once the one before it is stored or was refused */
  #next(): void {
    const { creates } = this.serving;
    if (creates.running) return;
    const next = creates.waiting.shift();
    if (next === undefined) return;
    creates.held -= next.base64.length;
    creates.running = true;
    const done = (): void => {
      creates.running = false;
      this.#next();
    };
    void this.#store(next).then(done, done);
  }

  /**
   * What is checked of a new file before it may wait: its path, its name, the host's rule and
   * that its bytes are a base64 text of no more than the limit. `atob` takes anything for a text
   * first: null is the four letters of its name to it, which are base64 for three bytes.
   */
  #newFile(message: MessageOf<"board.file.create">, life: number): NewFile | undefined {
    const { requestId, path } = message;
    const problem = new PathCheck(path).problem();
    const base64: unknown = message.base64;
    let failure: string | undefined;
    if (problem === "outside") failure = OUTSIDE;
    else if (!isNewAssetPath(path)) {
      // in the right folder, so it is the name: one the board can make of a picture called aux.png
      const named = /^assets\/[^/]+$/.test(path);
      failure = named ? NO_NAME : problem === "hidden" ? HIDDEN : NO_ASSET;
    } else if (!this.serving.rule.picture(path)) failure = this.server.noPicture(path);
    else if (typeof base64 !== "string") failure = NO_BYTES;
    else if (base64.length > BASE64_LIMIT) failure = TOO_LARGE;
    if (failure !== undefined || typeof base64 !== "string") {
      this.server.fail(requestId, failure ?? NO_BYTES);
      return undefined;
    }
    const mime = typeof message.mime === "string" ? message.mime : "";
    return { requestId, life, path, base64, mime };
  }

  create(message: MessageOf<"board.file.create">, life: number): void {
    const file = this.#newFile(message, life);
    if (file === undefined) return;
    const { creates } = this.serving;
    // One file is stored at a time, and those behind it wait with their bytes. What they hold
    // together has a limit, so a page cannot make the server keep more. Nothing waits while
    // nothing is stored, so the first file is always taken.
    if (creates.held + file.base64.length > HELD_FILES_LIMIT) {
      this.server.fail(file.requestId, BUSY_FILES);
      return;
    }
    if (!this.server.admit(file.requestId)) return;
    creates.held += file.base64.length;
    creates.waiting.push(file);
    this.#next();
  }
}
