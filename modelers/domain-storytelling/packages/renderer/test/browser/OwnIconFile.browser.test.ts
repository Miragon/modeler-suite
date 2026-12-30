import { afterEach, describe, expect, it } from "vitest";
import type { IconSanitizer } from "../../src/story-icons/IconArtwork.js";
import { IconFileRefusal, OwnIconFile } from "../../src/story-icons/OwnIconFile.js";
import { IconsDialog } from "./support/icons-dialog.js";
import { mounts } from "./support/mount.js";

const SVG = (content: string) => `<svg xmlns="http://www.w3.org/2000/svg">${content}</svg>`;

const PNG_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

function read(file: File): Promise<string> {
  const sanitizer = mounts.modeler().diagram.get<IconSanitizer>("domainStoryIconSanitizer");
  return new OwnIconFile(file, sanitizer).artwork();
}

describe("OwnIconFile", () => {
  afterEach(() => mounts.unmountAll());

  it("hands out the artwork as a story stores it, without what an editor puts around it", async () => {
    const drawn = '<?xml version="1.0"?>\n<!-- An editor -->\n' + SVG('<path d="M0 0h9v9z"/>');
    expect(await read(IconsDialog.svgFile("a.svg", drawn))).toBe(SVG('<path d="M0 0h9v9z"/>'));
    expect(await read(IconsDialog.svgFile("a.SVG", SVG('<path d="M0 0h9v9z"/>'), ""))).toContain(
      "M0 0h9v9z",
    );
  });

  it.each([
    ["a picture that is no SVG", IconsDialog.svgFile("logo.png", "x", "image/png"), /no SVG file/],
    ["text that is no XML", IconsDialog.svgFile("a.svg", "not an svg"), /can't be read as SVG, or/],
    ["XML that is no SVG", IconsDialog.svgFile("a.svg", "<html/>"), /can't be read as SVG, or/],
    [
      "the data URL of a picture",
      IconsDialog.svgFile("a.svg", PNG_URL),
      /can't be read as SVG, or/,
    ],
    ["an empty file", IconsDialog.svgFile("a.svg", ""), /can't be read as SVG, or/],
    [
      "nothing but a script",
      IconsDialog.svgFile("a.svg", SVG("<script>alert(1)</script>")),
      /“a\.svg” gives no icon/,
    ],
    [
      "nothing but a linked picture",
      IconsDialog.svgFile("a.svg", SVG('<image href="https://example.test/a.png"/>')),
      /“a\.svg” gives no icon/,
    ],
    [
      "a file no story should carry",
      IconsDialog.svgFile("a.svg", SVG(`<path d="${"M0 0h9v9z".repeat(20_000)}"/>`)),
      /“a\.svg” has 181 kB\. An icon may have 100 kB/,
    ],
  ])("refuses %s with a sentence for the user", async (_what, file, message) => {
    const refusal: unknown = await read(file).catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(IconFileRefusal);
    expect((refusal as Error).message).toMatch(message);
  });
});
