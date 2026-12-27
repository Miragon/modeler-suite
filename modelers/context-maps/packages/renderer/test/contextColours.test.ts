/// <reference types="node" />
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ALL_SUBDOMAIN_SPECS } from "@miragon/context-maps-schema-model";
import { ContextColours } from "../src/draw/index.js";
import { INK, INK_SOFT, NEUTRAL_FILL, NEUTRAL_STROKE } from "../src/draw/styles.js";
import { MIRAGON } from "../src/theme/index.js";
import { NON_TEXT_CONTRAST, TEXT_CONTRAST, pairBelow } from "./support/contrast.js";

const sourceRoot = join(dirname(fileURLToPath(import.meta.url)), "../src");

function typeScriptSources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
    .map((entry) => relative(sourceRoot, join(entry.parentPath, entry.name)));
}

/** The fills a context gets without a fill of its own: the three subdomain types and none. */
const DEFAULT_FILLS = [
  ...ALL_SUBDOMAIN_SPECS.map((spec) => ({ name: spec.label, fill: spec.fill })),
  { name: "unclassified", fill: NEUTRAL_FILL },
];

describe("context colours: the renderer's own colours come from the tokens", () => {
  it("draws no colour literal outside the token mirror (theme/palette.ts)", () => {
    const sources = typeScriptSources(sourceRoot).filter((path) => path !== "theme/palette.ts");
    expect(sources).toContain("draw/ContextMapsRenderer.ts");
    for (const path of sources) {
      const source = readFileSync(join(sourceRoot, path), "utf8");
      expect(source, path).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    }
  });

  it("draws an unclassified context white with a contour that keeps 3:1 on the canvas", () => {
    expect(NEUTRAL_FILL).toBe(MIRAGON.weiss);
    expect(NEUTRAL_STROKE).toBe(MIRAGON.kontur);
    expect(ContextColours.of({}).fill()).toBe(MIRAGON.weiss);
    expect(ContextColours.of({}).stroke()).toBe(MIRAGON.kontur);
    expect(pairBelow("contour", NEUTRAL_STROKE, MIRAGON.grau, NON_TEXT_CONTRAST)).toBeUndefined();
  });

  it("captions the team in --cd-text-leise, at least 4.5:1 on every default fill", () => {
    expect(INK_SOFT).toBe(MIRAGON.textLeise);
    for (const { name, fill } of DEFAULT_FILLS) {
      expect(pairBelow(name, INK_SOFT, fill, TEXT_CONTRAST)).toBeUndefined();
    }
    for (const spec of ALL_SUBDOMAIN_SPECS) {
      expect(ContextColours.of({ subdomainType: spec.type }).team(), spec.label).toBe(INK_SOFT);
    }
    expect(ContextColours.of({}).team()).toBe(INK_SOFT);
  });
});

describe("context colours: text on a fill is black or white (guide §10.6)", () => {
  it("takes whichever of schwarz and weiss has more contrast", () => {
    expect(ContextColours.readableText("#333333")).toBe(MIRAGON.weiss);
    expect(ContextColours.readableText("#000")).toBe(MIRAGON.weiss);
    // Either side of the crossover, where neither reaches 4.5:1.
    expect(ContextColours.readableText("#777777")).toBe(MIRAGON.weiss);
    expect(ContextColours.readableText("#808080")).toBe(INK);
    expect(ContextColours.readableText("#FFF")).toBe(INK);
  });

  it("keeps schwarz for a value it cannot read", () => {
    expect(ContextColours.readableText("navy")).toBe(INK);
  });

  it("names a context in schwarz on every default fill", () => {
    for (const { name, fill } of DEFAULT_FILLS) {
      expect(ContextColours.readableText(fill), name).toBe(INK);
      expect(pairBelow(name, INK, fill, TEXT_CONTRAST)).toBeUndefined();
    }
  });

  it("follows a fill the author set, for the name and for the team", () => {
    const dark = { subdomainType: "core" as const, fill: "#333333" };
    expect(ContextColours.of(dark).name()).toBe(MIRAGON.weiss);
    expect(ContextColours.of(dark).team()).toBe(MIRAGON.weiss);
    const light = { subdomainType: "core" as const, fill: "#FFFFFF" };
    expect(ContextColours.of(light).name()).toBe(INK);
    expect(ContextColours.of(light).team()).toBe(INK);
  });
});

/** Every context the notation colours on its own: the three subdomain types and none. */
const DEFAULT_CONTEXTS = [
  ...ALL_SUBDOMAIN_SPECS.map((spec) => ({
    name: spec.label,
    context: { subdomainType: spec.type },
  })),
  { name: "unclassified", context: {} },
];

function failures(pairs: Array<string | undefined>): string[] {
  return pairs.filter((pair): pair is string => pair !== undefined);
}

describe("notation contrast: every text reaches 4.5:1, no exception (guide §3.6, §10.6)", () => {
  it("names, subdomain badges and team captions on every default fill", () => {
    const pairs = DEFAULT_CONTEXTS.flatMap(({ name, context }) => {
      const fill = ContextColours.of(context).fill();
      return [
        pairBelow(`${name} name`, ContextColours.of(context).name(), fill, TEXT_CONTRAST),
        pairBelow(`${name} team`, ContextColours.of(context).team(), fill, TEXT_CONTRAST),
        ...("subdomainType" in context
          ? [pairBelow(`${name} badge`, ContextColours.of(context).badge(), fill, TEXT_CONTRAST)]
          : []),
      ];
    });
    expect(failures(pairs)).toEqual([]);
  });
});

describe("notation contrast: every structural line reaches 3:1 on the canvas ground", () => {
  it("the subdomain glyph on its box", () => {
    const pairs = ALL_SUBDOMAIN_SPECS.map((spec) =>
      pairBelow(
        `${spec.label} glyph`,
        ContextColours.of({ subdomainType: spec.type }).badge(),
        spec.fill,
        NON_TEXT_CONTRAST,
      ),
    );
    expect(failures(pairs)).toEqual([]);
  });
});
