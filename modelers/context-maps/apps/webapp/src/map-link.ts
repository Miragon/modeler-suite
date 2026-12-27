import LZString from "lz-string";
import type { ShareLinkCodec } from "@miragon/modeler-shell/web";
import {
  parseDocument,
  parseDocumentText,
  serializeDocument,
  serializeDocumentText,
  type CmDocument,
} from "@miragon/context-maps-schema-model";

/** The hash never reaches a server, so the link carries the map without a backend. */
const HASH_KEY = "d";

/** Past this many characters of the map the address bar of some browsers cuts the link short. */
const LONGEST_ENCODED_MAP = 30_000;

/** The longest hash the address follows a change with: `#d=` and the encoded map. */
export const MAX_HASH_LENGTH = `#${HASH_KEY}=`.length + LONGEST_ENCODED_MAP;

/** A map as a share link carries it. */
export class MapLink {
  private constructor(private readonly document: CmDocument) {}

  static of(document: CmDocument): MapLink {
    return new MapLink(document);
  }

  hash(): string {
    return LZString.compressToEncodedURIComponent(serializeDocument(this.document, false));
  }

  /** The map in `hash`, or null when it carries none or one that is no valid map. */
  static read(hash: string): CmDocument | null {
    const encoded = MapLink.#hashParameters(hash).get(HASH_KEY);
    if (!encoded) return null;
    try {
      const json = LZString.decompressFromEncodedURIComponent(encoded);
      if (!json) return null;
      const parsed = parseDocument(JSON.parse(json));
      return parsed.ok ? parsed.document : null;
    } catch {
      return null;
    }
  }

  /** Whether `hash` carries a map at all, readable or not (a link cut off when it was copied). */
  static holdsDocument(hash: string): boolean {
    return MapLink.#hashParameters(hash).has(HASH_KEY);
  }

  static #hashParameters(hash: string): URLSearchParams {
    return new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  }
}

/** The shell's share link in the `#d=` form of every Context Maps link so far. */
export class MapLinkCodec implements ShareLinkCodec {
  holdsDocument(hash: string): boolean {
    return MapLink.holdsDocument(hash);
  }

  /** The map's canonical file text, as the canvas exports it, or null for no valid map. */
  async read(hash: string): Promise<string | null> {
    const document = MapLink.read(hash);
    return document === null ? null : serializeDocumentText(document);
  }

  async hashOf(text: string): Promise<string> {
    const parsed = parseDocumentText(text);
    if (!parsed.ok) throw new Error(parsed.error);
    return `#${HASH_KEY}=${MapLink.of(parsed.document).hash()}`;
  }
}
