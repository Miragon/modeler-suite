import { readFileSync } from "node:fs";
import { join } from "node:path";
import { build, type Plugin } from "vite";
import { describe, expect, it } from "vitest";
import { sourceAliases } from "../build/aliases.mjs";
import { cssBaseAliases, cssBaseOnce } from "../build/css-base.mjs";
import {
  caughtByBase,
  EDITORS,
  importsOf,
  MODELERS,
  rendererSheets,
} from "./support/suite-sheets.js";

/**
 * The shared sheet base once (`build/css-base.mjs`): the aliases for Vite and the plugin for
 * esbuild empty the base imports of the renderer sheets and leave the page's, and in a Vite build
 * the base stands once, before every renderer's own rules. That they catch the base imports of
 * every renderer sheet of the suite is held in `build-helpers.sync.test.ts`.
 */

describe("the shared sheet base", () => {
  const ROOT_CLASSES = [
    ".wardley-container",
    ".event-storming-container",
    ".tt-djs-container",
    ".cm-djs-container",
    ".vc-container",
    ".c4-container",
    ".business-model-canvas-container",
  ];
  const BASE_PAD_RULE = "\n.djs-context-pad.open {";
  const CONTEXT_MAPS_PAD_RULE = ":where(.cm-djs-container) .djs-context-pad.open {";
  const CANVAS_MAPPING_RULE = ".cd-c-fill-grund {";

  // The base once, through specifiers the helper leaves alone, then the seven sheets by name
  // with Context Maps in the middle: three renderers bring their base after its pad rule.
  const PAGE_IMPORTS = [
    "diagram-js/assets/diagram-js.css?base",
    join(MODELERS, "wardley-maps/packages/renderer/src/theme/cd-canvas.css"),
    "@miragon/wardley-renderer/assets/wardley.css",
    "@miragon/event-storming-renderer/assets/event-storming.css",
    "@miragon/team-topologies-renderer/assets/team-topologies.css",
    "@miragon/context-maps-renderer/assets/context-maps.css",
    "@miragon/value-chain-renderer/assets/value-chain.css",
    "@miragon/c4-renderer/assets/c4.css",
    "@miragon/business-model-canvas-renderer/assets/business-model-canvas.css",
  ];

  const ENTRY = "\0sheets-of-a-page";
  const pageOfSheets: Plugin = {
    name: "page-of-sheets",
    resolveId: (id) => (id === "sheets-of-a-page" ? ENTRY : undefined),
    load: (id) =>
      id === ENTRY
        ? PAGE_IMPORTS.map((specifier) => `import ${JSON.stringify(specifier)};`).join("\n")
        : undefined,
  };

  async function builtSheet(alias: Array<{ find: string | RegExp; replacement: string }>) {
    const result = await build({
      configFile: false,
      root: EDITORS,
      logLevel: "silent",
      publicDir: false,
      resolve: { alias },
      plugins: [pageOfSheets],
      build: {
        write: false,
        minify: false,
        cssMinify: false,
        rolldownOptions: { input: "sheets-of-a-page" },
      },
    });
    const outputs = Array.isArray(result) ? result : [result];
    const sheets = outputs
      .flatMap((output) => ("output" in output ? output.output : []))
      .filter((file) => file.type === "asset" && file.fileName.endsWith(".css"))
      .map((file) => (file.type === "asset" ? String(file.source) : ""));
    expect(sheets).toHaveLength(1);
    return sheets[0]!;
  }

  const offsetsOf = (sheet: string, rule: string): number[] => {
    const offsets: number[] = [];
    for (let at = sheet.indexOf(rule); at !== -1; at = sheet.indexOf(rule, at + 1))
      offsets.push(at);
    return offsets;
  };

  it("leaves the specifiers a page loads the base through", () => {
    for (const specifier of PAGE_IMPORTS) expect(caughtByBase(specifier), specifier).toBe(false);
  });

  it("puts a sheet without a rule in their place", () => {
    for (const { replacement } of cssBaseAliases) {
      const sheet = readFileSync(replacement, "utf8");
      expect(sheet.replace(/\/\*[\s\S]*?\*\//g, "").trim()).toBe("");
    }
  });

  it("gives esbuild a plugin that empties the same two imports", () => {
    const resolvers: Array<{ filter: RegExp; resolve: (args: { path: string }) => unknown }> = [];
    const loaders: Array<{ namespace: string; load: () => unknown }> = [];
    cssBaseOnce.setup({
      onResolve: (options, resolve) => void resolvers.push({ filter: options.filter, resolve }),
      onLoad: (options, load) => void loaders.push({ namespace: options.namespace, load }),
    });
    expect(resolvers).toHaveLength(1);
    expect(loaders).toHaveLength(1);
    const { filter, resolve } = resolvers[0]!;
    for (const sheet of rendererSheets) {
      expect(importsOf(sheet).filter((specifier) => filter.test(specifier))).toEqual(
        importsOf(sheet).filter(caughtByBase),
      );
    }
    for (const specifier of PAGE_IMPORTS) expect(filter.test(specifier), specifier).toBe(false);
    expect(resolve({ path: "../theme/cd-canvas.css" })).toEqual({
      path: "../theme/cd-canvas.css",
      namespace: loaders[0]!.namespace,
    });
    expect(loaders[0]!.load()).toEqual({ contents: "", loader: "css" });
  });

  it("in a Vite build the base stands once, before every renderer's own rules", async () => {
    const sheet = await builtSheet([...cssBaseAliases, ...sourceAliases]);
    const firstOwnRule = Math.min(...ROOT_CLASSES.map((root) => sheet.indexOf(root)));
    for (const root of ROOT_CLASSES) expect(sheet.indexOf(root), root).toBeGreaterThan(-1);

    const basePad = offsetsOf(sheet, BASE_PAD_RULE);
    expect(basePad).toHaveLength(1);
    expect(basePad[0]).toBeLessThan(firstOwnRule);
    expect(offsetsOf(sheet, CONTEXT_MAPS_PAD_RULE)[0]).toBeGreaterThan(basePad[0]!);

    const mapping = offsetsOf(sheet, CANVAS_MAPPING_RULE);
    expect(mapping).toHaveLength(1);
    expect(mapping[0]).toBeLessThan(firstOwnRule);
  }, 60_000);

  // The reason the helper exists, kept as a test: the day a build puts the base once by itself,
  // this fails and the helper can go.
  it("without the helper every sheet brings the base, some after Context Maps' pad rule", async () => {
    const sheet = await builtSheet(sourceAliases);
    const basePad = offsetsOf(sheet, BASE_PAD_RULE);
    expect(basePad).toHaveLength(1 + rendererSheets.length);
    expect(basePad.at(-1)).toBeGreaterThan(offsetsOf(sheet, CONTEXT_MAPS_PAD_RULE)[0]!);
  }, 60_000);
});
