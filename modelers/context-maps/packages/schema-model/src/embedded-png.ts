/** PNG tEXt keyword under which the embedded scene is stored. */
export const EMBED_KEYWORD = "context-maps-map";

/** UTF-8 -> URL-safe Base64 (A-Za-z0-9-_, without padding). */
export function encodeDoc(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** URL-safe Base64 -> UTF-8 (counterpart to `encodeDoc`). */
export function decodeDoc(b64: string): string {
  const norm = b64.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(norm);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/**
 * Inserts a tEXt chunk (keyword\0text) before IEND. Any tEXt chunk with the same keyword is
 * removed first: the reader takes the first one, so a second insert would otherwise keep reading
 * the old text.
 */
export function pngInsertText(png: Uint8Array, keyword: string, text: string): Uint8Array {
  const data = new Uint8Array([...PngFile.latin1(keyword), 0, ...PngFile.latin1(text)]);
  const type = PngFile.latin1("tEXt");
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(type, 4);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, PngFile.crc32(new Uint8Array([...type, ...data])));

  const kept = new PngFile(png).withoutTextChunks(keyword);
  const iendStart = new PngFile(kept).iendStart();
  const out = new Uint8Array(kept.length + chunk.length);
  out.set(kept.subarray(0, iendStart), 0);
  out.set(chunk, iendStart);
  out.set(kept.subarray(iendStart), iendStart + chunk.length);
  return out;
}

/** Reads the text of the FIRST tEXt chunk with the given keyword (or null if none exists). */
export function pngExtractText(png: Uint8Array, keyword: string): string | null {
  return new PngFile(png).textOf(keyword);
}

interface ChunkSpan {
  readonly type: string;
  readonly start: number;
  readonly dataStart: number;
  readonly dataEnd: number;
  readonly end: number;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

class PngFile {
  constructor(private readonly png: Uint8Array) {}

  static crc32(bytes: Uint8Array): number {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  static latin1(str: string): Uint8Array {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
    return out;
  }

  /** Latin-1 bytes -> string (in chunks, so even large texts don't blow the call stack). */
  static latin1Decode(bytes: Uint8Array): string {
    let out = "";
    // Under the spread-argument limit.
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      out += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
    }
    return out;
  }

  textOf(keyword: string): string | null {
    for (const chunk of this.#chunks()) {
      const textChunk = this.#textChunkOf(chunk);
      if (textChunk?.keyword === keyword) return PngFile.latin1Decode(textChunk.text);
    }
    return null;
  }

  withoutTextChunks(keyword: string): Uint8Array {
    const png = this.png;
    const kept: Uint8Array[] = [];
    let copiedUpTo = 0;
    for (const chunk of this.#chunks()) {
      if (this.#textChunkOf(chunk)?.keyword !== keyword) continue;
      kept.push(png.subarray(copiedUpTo, chunk.start));
      copiedUpTo = chunk.end;
    }
    if (copiedUpTo === 0) return png;
    kept.push(png.subarray(copiedUpTo));
    const out = new Uint8Array(kept.reduce((length, part) => length + part.length, 0));
    let written = 0;
    for (const part of kept) {
      out.set(part, written);
      written += part.length;
    }
    return out;
  }

  iendStart(): number {
    for (const chunk of this.#chunks()) {
      if (chunk.type === "IEND") return chunk.start;
    }
    return this.png.length;
  }

  /** The chunks after the PNG signature, up to and including IEND. */
  *#chunks(): Generator<ChunkSpan> {
    const png = this.png;
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    let start = 8;
    while (start + 8 <= png.length) {
      const length = view.getUint32(start);
      const type = String.fromCharCode(
        png[start + 4]!,
        png[start + 5]!,
        png[start + 6]!,
        png[start + 7]!,
      );
      const dataStart = start + 8;
      const dataEnd = Math.min(dataStart + length, png.length);
      const end = Math.min(dataEnd + 4, png.length);
      yield { type, start, dataStart, dataEnd, end };
      if (type === "IEND") return;
      start = end;
    }
  }

  #textChunkOf(chunk: ChunkSpan): { keyword: string; text: Uint8Array } | undefined {
    if (chunk.type !== "tEXt") return undefined;
    const data = this.png.subarray(chunk.dataStart, chunk.dataEnd);
    const separator = data.indexOf(0);
    if (separator < 0) return undefined;
    return {
      keyword: PngFile.latin1Decode(data.subarray(0, separator)),
      text: data.subarray(separator + 1),
    };
  }
}
