import { DeflateLinkCodec, type ShareLinkCodec } from "@miragon/modeler-shell/web";

/** A share link in pasted text: a whole address or just its hash. */
const LINK_IN_TEXT = /#mz?=[A-Za-z0-9_-]*/;

/**
 * The map's share link: the OWM text compressed in the address's hash (`#mz=`, deflate-raw,
 * URL-safe Base64), the older uncompressed `#m=` still read. A link that reads as no text at all
 * holds no map: it was cut off on its way, as a damaged one was.
 */
export class MapLinkCodec implements ShareLinkCodec {
  readonly #deflate = new DeflateLinkCodec();

  holdsDocument(hash: string): boolean {
    return this.#deflate.holdsDocument(hash);
  }

  async read(hash: string): Promise<string | null> {
    const text = await this.#deflate.read(hash);
    return text?.trim() ? text : null;
  }

  hashOf(text: string): Promise<string> {
    return this.#deflate.hashOf(text);
  }

  /** The hash of a share link in pasted text, or undefined for text without one. */
  static linkIn(text: string): string | undefined {
    return LINK_IN_TEXT.exec(text.trim())?.[0];
  }
}
