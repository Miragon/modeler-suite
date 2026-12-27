/**
 * How a document travels in the address's hash. A web app shares an editable document as a link,
 * never as a picture; the codec decides the hash's form, `ShareLink` reads and writes it.
 */
export interface ShareLinkCodec {
  /** Whether the hash carries a document at all, readable or not (a link cut off when copied). */
  holdsDocument(hash: string): boolean;
  /** The document's text in the hash; `null` without one or when it cannot be read. */
  read(hash: string): Promise<string | null>;
  /** The hash that carries this text, `#` included. */
  hashOf(text: string): Promise<string>;
}

const COMPRESSED_PREFIX = "#mz=";
const LEGACY_PREFIX = "#m=";

/** The most bytes a link inflates to: a link of a few kilobytes must not freeze the tab. */
const LONGEST_SHARED_TEXT = 5 * 1024 * 1024;

/**
 * `#mz=`: the text as UTF-8, deflate-raw (browser-native, no CDN), URL-safe Base64 without
 * padding; real documents shrink five- to eightfold. Reads the uncompressed `#m=` of older links.
 */
export class DeflateLinkCodec implements ShareLinkCodec {
  holdsDocument(hash: string): boolean {
    return hash.startsWith(COMPRESSED_PREFIX) || hash.startsWith(LEGACY_PREFIX);
  }

  async read(hash: string): Promise<string | null> {
    try {
      if (hash.startsWith(COMPRESSED_PREFIX)) {
        const deflated = DeflateLinkCodec.fromBase64Url(hash.slice(COMPRESSED_PREFIX.length));
        const inflated = await DeflateLinkCodec.piped(
          deflated,
          new DecompressionStream("deflate-raw"),
          LONGEST_SHARED_TEXT,
        );
        return new TextDecoder().decode(inflated);
      }
      if (hash.startsWith(LEGACY_PREFIX)) {
        return new TextDecoder().decode(
          DeflateLinkCodec.fromBase64Url(hash.slice(LEGACY_PREFIX.length)),
        );
      }
    } catch {
      return null;
    }
    return null;
  }

  async hashOf(text: string): Promise<string> {
    const encoded = new TextEncoder().encode(text);
    return (
      COMPRESSED_PREFIX +
      DeflateLinkCodec.toBase64Url(
        await DeflateLinkCodec.piped(encoded, new CompressionStream("deflate-raw")),
      )
    );
  }

  private static toBase64Url(bytes: Uint8Array): string {
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  private static fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
    let base64 = text.replace(/-/g, "+").replace(/_/g, "/");
    const padding = base64.length % 4;
    if (padding) base64 += "=".repeat(4 - padding);
    return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  }

  private static async piped(
    bytes: Uint8Array<ArrayBuffer>,
    transform: CompressionStream | DecompressionStream,
    longest = Number.POSITIVE_INFINITY,
  ): Promise<Uint8Array> {
    const source = new ReadableStream<BufferSource>({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    });
    const reader = source.pipeThrough(transform).getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      length += read.value.length;
      if (length > longest) {
        await reader.cancel();
        throw new RangeError(`the shared document is longer than ${longest} bytes`);
      }
      chunks.push(read.value);
    }
    const joined = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      joined.set(chunk, offset);
      offset += chunk.length;
    }
    return joined;
  }
}

/** When the address follows the document: after every change, or until the first one. */
export type LinkFollowing = "every-change" | "until-change";

export interface ShareLinkOptions {
  codec: ShareLinkCodec;
  following: LinkFollowing;
  /** Waits this long after a change before the address follows; flushed when the page goes. */
  delayMs: number;
  /** The longest hash the address carries; a longer link leaves the address without a hash. */
  longestHash?: number | undefined;
  /** Whether Share copies the page's query too (`?from=…`), as the address bar holds it. */
  shareWithQuery?: boolean | undefined;
  /**
   * The least time between two writes of the address when it follows at once: a change after a
   * quiet moment is written at once, the changes of a burst wait and only the last is written.
   */
  leastIntervalMs?: number | undefined;
}

/** How long a write the browser refused waits before it is tried again. */
const REFUSED_WRITE_RETRY_MS = 1000;

/** The parameter after the document that names the view a link opens on: `#mz=…&v=<view>`. */
const VIEW_PARAMETER = "&v=";

/**
 * The document's link in the page's address. Every write replaces the history entry and so fires
 * no `hashchange`: a `hashchange` is a link pasted into the open tab. A link may name the view of
 * the document it opens on after the codec's part, `&v=<view>`.
 */
export class ShareLink {
  readonly #window: Window;
  readonly #options: ShareLinkOptions;
  #pending: ReturnType<typeof setTimeout> | undefined;
  #pendingWrite: (() => void) | undefined;
  #retry: ReturnType<typeof setTimeout> | undefined;
  /** Counts the writes, so one that a later write overtook while compressing is dropped. */
  #writes = 0;
  #lastWrite = Number.NEGATIVE_INFINITY;
  readonly #flush = (): void => this.flush();

  constructor(window: Window, options: ShareLinkOptions) {
    this.#window = window;
    this.#options = options;
    window.addEventListener("beforeunload", this.#flush);
    window.addEventListener("pagehide", this.#flush);
  }

  holdsDocument(): boolean {
    return this.#options.codec.holdsDocument(this.#window.location.hash);
  }

  read(): Promise<string | null> {
    return this.#options.codec.read(this.#documentPart());
  }

  /** The view the link names, undefined for none. */
  readView(): string | undefined {
    const { hash } = this.#window.location;
    const at = hash.indexOf(VIEW_PARAMETER);
    if (at === -1) return undefined;
    try {
      return decodeURIComponent(hash.slice(at + VIEW_PARAMETER.length)) || undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Writes the link of `text`, on `view` when given. Resolves to whether the address carries it,
   * false for one longer than `longestHash`. Never rejects: a write the browser refuses (WebKit,
   * after a burst) is tried again.
   */
  async write(text: string, view?: string): Promise<boolean> {
    const write = ++this.#writes;
    const hash = await this.#hashOf(text, view);
    if (hash.length > (this.#options.longestHash ?? Number.POSITIVE_INFINITY)) {
      this.clear();
      return false;
    }
    this.#replace(hash, write);
    return true;
  }

  /** A clean address: the path and the query stay, the hash goes. */
  clear(): void {
    const { pathname, search } = this.#window.location;
    this.#replace(pathname + search, ++this.#writes);
  }

  /** The whole address that opens this text, on `view` when given. */
  async url(text: string, view?: string): Promise<string> {
    const { origin, pathname, search } = this.#window.location;
    const query = this.#options.shareWithQuery ? search : "";
    return `${origin}${pathname}${query}${await this.#hashOf(text, view)}`;
  }

  /**
   * The document changed; `text` is undefined for an empty one, whose address carries no hash, so
   * an empty start stays shareable. `fromLink` marks the change that opened the link itself.
   * `view` is the view the canvas shows, which the address names with the document.
   */
  follow(
    text: () => string | undefined,
    change: { fromLink: boolean },
    view: () => string | undefined = () => undefined,
  ): void {
    if (this.#options.following === "until-change") {
      if (!change.fromLink) this.#schedule(() => this.clear());
      return;
    }
    this.#schedule(() => {
      const current = text();
      if (current === undefined) this.clear();
      else void this.write(current, view());
    });
  }

  flush(): void {
    const write = this.#pendingWrite;
    this.#cancel();
    if (!write) return;
    this.#lastWrite = Date.now();
    write();
  }

  stop(): void {
    this.#cancel();
    this.#writes += 1;
    clearTimeout(this.#retry);
    this.#window.removeEventListener("beforeunload", this.#flush);
    this.#window.removeEventListener("pagehide", this.#flush);
  }

  /** The hash without the view it names: what the codec reads. */
  #documentPart(): string {
    const { hash } = this.#window.location;
    const at = hash.indexOf(VIEW_PARAMETER);
    return at === -1 ? hash : hash.slice(0, at);
  }

  async #hashOf(text: string, view: string | undefined): Promise<string> {
    const hash = await this.#options.codec.hashOf(text);
    return view ? `${hash}${VIEW_PARAMETER}${encodeURIComponent(view)}` : hash;
  }

  #schedule(write: () => void): void {
    const { delayMs, leastIntervalMs = 0 } = this.#options;
    if (delayMs > 0) {
      this.#cancel();
      this.#pendingWrite = write;
      this.#pending = setTimeout(() => this.flush(), delayMs);
      return;
    }
    this.#pendingWrite = write;
    // A burst: the last change waits for the interval.
    if (this.#pending !== undefined) return;
    const wait = this.#lastWrite + leastIntervalMs - Date.now();
    if (wait <= 0) this.flush();
    else this.#pending = setTimeout(() => this.flush(), wait);
  }

  /** Writes the address unless a later write overtook this one; a refused one is tried again. */
  #replace(url: string, write: number): void {
    if (write !== this.#writes) return;
    clearTimeout(this.#retry);
    try {
      this.#window.history.replaceState(null, "", url);
    } catch {
      this.#retry = setTimeout(() => this.#replace(url, write), REFUSED_WRITE_RETRY_MS);
    }
  }

  #cancel(): void {
    clearTimeout(this.#pending);
    this.#pending = undefined;
    this.#pendingWrite = undefined;
  }
}

/**
 * Copies a text the clipboard waits for, through one navigator.
 */
export class ClipboardCopy {
  constructor(private readonly navigator: Navigator) {}

  /**
   * Copies text that is still being computed, such as a compressed link. Call it synchronously
   * inside the click: Safari allows a clipboard write only during the user gesture, and a
   * ClipboardItem whose value is a promise keeps the gesture while the text is produced. Rejects
   * when the clipboard is missing (an insecure origin) or refuses, so no copy is claimed blindly.
   */
  async copyTextWhenReady(text: Promise<string>): Promise<void> {
    const clipboard = this.navigator.clipboard as Clipboard | undefined;
    if (!clipboard) throw new Error("The clipboard is not available here.");
    if (typeof clipboard.write === "function" && typeof ClipboardItem !== "undefined") {
      try {
        const blob = text.then((value) => new Blob([value], { type: "text/plain" }));
        await clipboard.write([new ClipboardItem({ "text/plain": blob })]);
        return;
      } catch {
        // Older engines reject a promise in a ClipboardItem; a plain write may still work.
      }
    }
    await clipboard.writeText(await text);
  }
}
