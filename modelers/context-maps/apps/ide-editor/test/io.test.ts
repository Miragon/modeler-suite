import { beforeEach, describe, expect, it, vi } from "vitest";
import { MIRAGON } from "@miragon/context-maps-renderer";
import { svgToPng } from "@miragon/modeler-shell/export";
import type * as ShellExport from "@miragon/modeler-shell/export";
import { EMBED_KEYWORD, decodeDoc, pngExtractText } from "@miragon/context-maps-schema-model";
import { EmbeddedMap } from "../src/io.js";

vi.mock("@miragon/modeler-shell/export", async (importOriginal) => ({
  ...(await importOriginal<typeof ShellExport>()),
  svgToPng: vi.fn(),
}));

const MAP = '{"title":"Shop"}';

function rasterisedPng(): Blob {
  // The PNG signature and an empty IEND chunk with its CRC: the least a PNG holds.
  const bytes = Uint8Array.of(
    ...[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    ...[0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82],
  );
  return new Blob([bytes], { type: "image/png" });
}

async function embeddedMap(blob: Blob): Promise<string | undefined> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const embedded = pngExtractText(bytes, EMBED_KEYWORD);
  return embedded === null ? undefined : decodeDoc(embedded);
}

beforeEach(() => vi.mocked(svgToPng).mockReset());

describe("EmbeddedMap.toPng", () => {
  it("draws on the light ground with the five Geist subsets and keeps the map in the file", async () => {
    vi.mocked(svgToPng).mockResolvedValue(rasterisedPng());

    const { blob, fontFallback } = await new EmbeddedMap("<svg/>", MAP).toPng();

    expect(fontFallback).toBe(false);
    expect(await embeddedMap(blob)).toBe(MAP);
    const [svg, options] = vi.mocked(svgToPng).mock.calls[0]!;
    expect(svg).toBe("<svg/>");
    expect(options?.background).toBe(MIRAGON.grau);
    expect(options?.fonts).toHaveLength(5);
  });

  it("reports that Geist could not be embedded and still returns the picture with the map", async () => {
    vi.mocked(svgToPng).mockImplementation((_svg, options) => {
      options?.onFontFallback?.(new Error("the font file answered 404"));
      return Promise.resolve(rasterisedPng());
    });

    const { blob, fontFallback } = await new EmbeddedMap("<svg/>", MAP).toPng();

    expect(fontFallback).toBe(true);
    expect(await embeddedMap(blob)).toBe(MAP);
  });
});
