import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Drift guard: the renderer's stylesheet reads the design-system roles only, and the files in
 * `theme/` are unchanged copies of the design system's assets.
 */
function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8");
}

const css = readSource("../src/style/domain-storytelling.css");
/** What overrides egon-core's fixed look until a host can set it (egon-core#501). */
const interimCss = readSource("../src/style/egon-core-look.interim.css");
const dialogsCss = readSource("../src/style/dialogs.css");
const storyIconsCss = readSource("../src/style/story-icons.css");
const replayCss = readSource("../src/style/replay.css");
const THEME_DIRECTORY = "modelers/domain-storytelling/packages/renderer/src/theme";
const VENDORED_FILES = ["cd-tokens.generated.css", "cd-tokens.generated.json"];

/** sha256 of every copy, as `brand-assets.mjs` of the `miragon-brand` plugin records it. */
const BRAND_ASSET_CHECKSUMS = new Map(
  readSource("../../../../../.miragon/brand-assets.sha256")
    .trim()
    .split("\n")
    .map((line) => line.split(/\s+/).reverse() as [string, string]),
);

function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "");
}

function tokensOf(source: string): string[] {
  return [...withoutComments(source).matchAll(/var\((--cd-[\w-]+)/g)].map((match) => match[1]!);
}

const ROLE_OR_MODE_INDEPENDENT = /^--cd-(ui-[\w-]+|radius-\w+|shadow-\d|ease(-out)?|motion-\w+)$/;

describe("theme.sync: the stylesheets take every colour from the roles", () => {
  it.each([
    ["domain-storytelling.css", css],
    ["egon-core-look.interim.css", interimCss],
    ["dialogs.css", dialogsCss],
    ["story-icons.css", storyIconsCss],
    ["replay.css", replayCss],
  ])("%s declares no colour literal: no hex, rgb() or hsl() value", (_name, source) => {
    expect(withoutComments(source)).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  });

  it.each([
    ["domain-storytelling.css", css],
    ["story-icons.css", storyIconsCss],
    ["replay.css", replayCss],
  ])(
    "%s reads only roles and mode-independent tokens, never a fixed palette colour",
    (_n, source) => {
      const used = tokensOf(source);
      expect(used.length).toBeGreaterThan(10);
      for (const token of used) expect(token).toMatch(ROLE_OR_MODE_INDEPENDENT);
    },
  );

  it.each([
    ["egon-core-look.interim.css", interimCss],
    ["dialogs.css", dialogsCss],
  ])("%s fixes only guide §8's primary button: blue with white text", (_name, source) => {
    const fixed = tokensOf(source).filter((token) => !ROLE_OR_MODE_INDEPENDENT.test(token));
    expect([...new Set(fixed)].sort()).toEqual(["--cd-blau", "--cd-blau-link", "--cd-weiss"]);
  });

  it("loads the tokens first, then egon-core's sheet, then what overrides it", () => {
    const imports = [...withoutComments(css).matchAll(/@import\s+"([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(imports).toEqual([
      "../theme/cd-tokens.generated.css",
      "egon-core/style.css",
      "./egon-core-look.interim.css",
      "./dialogs.css",
      "./story-icons.css",
      "./replay.css",
    ]);
  });

  it("keeps every rule for egon-core's own look in the interim sheet (egon-core#501)", () => {
    for (const part of ["data-numbering-popup", "egon-color-picker", "autocomplete", "egon-replay"])
      expect(withoutComments(css), part).not.toContain(part);
  });
});

describe("theme.sync: the vendored design-system files", () => {
  it.each(VENDORED_FILES)("keeps %s byte for byte as brand-assets.mjs copied it", (name) => {
    const bytes = readFileSync(fileURLToPath(new URL(`../src/theme/${name}`, import.meta.url)));
    const recorded = BRAND_ASSET_CHECKSUMS.get(`${THEME_DIRECTORY}/${name}`);
    expect(recorded, `${name} in .miragon/brand-assets.sha256`).toBeDefined();
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(recorded);
  });

  it("vendors no cd-canvas.css, which the board would count", () => {
    expect(() => readSource("../src/theme/cd-canvas.css")).toThrow();
  });
});
