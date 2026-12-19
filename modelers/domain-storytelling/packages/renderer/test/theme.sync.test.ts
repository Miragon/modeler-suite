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

describe("theme.sync: domain-storytelling.css takes every colour from the roles", () => {
  it("declares no colour literal: no hex, rgb() or hsl() value", () => {
    expect(withoutComments(css)).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  });

  it("reads only roles and mode-independent tokens, never a fixed palette colour", () => {
    const used = [...withoutComments(css).matchAll(/var\((--cd-[\w-]+)/g)].map(
      (match) => match[1]!,
    );
    expect(used.length).toBeGreaterThan(10);
    for (const token of used) {
      expect(token).toMatch(/^--cd-(ui-[\w-]+|radius-\w+|shadow-\d|ease(-out)?|motion-\w+)$/);
    }
  });

  it("loads the tokens first, then egon-core's sheet", () => {
    const imports = [...withoutComments(css).matchAll(/@import\s+"([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(imports).toEqual(["../theme/cd-tokens.generated.css", "egon-core/style.css"]);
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
