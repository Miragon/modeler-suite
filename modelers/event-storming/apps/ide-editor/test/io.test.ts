// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PngExportOptions } from "@miragon/modeler-shell/export";
import vendoredTokens from "@miragon/event-storming-renderer/theme/cd-tokens.generated.json" with { type: "json" };

const svgToPng = vi.hoisted(() =>
  vi.fn<(svg: string, options: PngExportOptions) => Promise<Blob>>(),
);
vi.mock("@miragon/modeler-shell/export", () => ({ svgToPng }));
// The real module imports the font files as data: URLs, which only the esbuild build resolves.
vi.mock("../src/geist-faces.js", () => ({
  GEIST_FACES: [{ src: "data:font/woff2;base64,AAAA", unicodeRange: "U+0000-00FF" }],
}));

const { GEIST_FACES } = await import("../src/geist-faces.js");
const { PNG_BACKGROUND, BoardPicture } = await import("../src/io.js");

function optionsOfLastCall(): PngExportOptions {
  return svgToPng.mock.calls.at(-1)![1];
}

beforeEach(() => {
  svgToPng.mockReset();
  svgToPng.mockResolvedValue(new Blob(["png!"], { type: "image/png" }));
});

describe("the webview's PNG export", () => {
  it("fills the ground of guide §10.7, hell['--cd-ui-grund']", () => {
    expect(PNG_BACKGROUND).toBe(vendoredTokens.hell["--cd-ui-grund"]);
  });

  it("draws at 2× on that ground, with Geist as data: URLs", async () => {
    await new BoardPicture("<svg/>").png();

    expect(svgToPng.mock.calls[0]![0]).toBe("<svg/>");
    expect(optionsOfLastCall()).toMatchObject({
      background: vendoredTokens.hell["--cd-ui-grund"],
      fonts: GEIST_FACES,
    });
    expect(optionsOfLastCall().scale).toBeUndefined();
  });

  it("draws the transparent variant at 4× without a ground", async () => {
    await new BoardPicture("<svg/>").png(true);

    expect(optionsOfLastCall()).toMatchObject({
      background: "transparent",
      scale: 4,
      fonts: GEIST_FACES,
    });
  });

  it("hands over the shell's PNG as it is, for the host to encode", async () => {
    const { png } = await new BoardPicture("<svg/>").png();

    expect(await png.text()).toBe("png!");
  });

  it("reports the system font only when the shell says the labels fell back", async () => {
    expect((await new BoardPicture("<svg/>").png()).fontFallback).toBe(false);

    svgToPng.mockImplementationOnce(async (_svg, options) => {
      options.onFontFallback?.(new Error("Geist could not be read"));
      return new Blob(["png!"], { type: "image/png" });
    });

    expect((await new BoardPicture("<svg/>").png()).fontFallback).toBe(true);
  });

  it("lets a rejection of the shell through, for the app to word", async () => {
    svgToPng.mockRejectedValueOnce(new Error("@miragon/modeler-shell/export: could not draw"));

    await expect(new BoardPicture("<svg/>").png()).rejects.toThrow("could not draw");
  });
});
