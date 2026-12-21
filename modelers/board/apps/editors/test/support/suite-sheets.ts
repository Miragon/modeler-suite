/**
 * The sheets of the suite's seven diagram-js renderers, as the board's build helpers meet them,
 * and the imports each of them writes.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cssBaseAliases } from "../../build/css-base.mjs";

export const MODELERS = fileURLToPath(new URL("../../../../../", import.meta.url));
export const EDITORS = fileURLToPath(new URL("../../", import.meta.url));

/** The seven sheets of the suite's diagram-js renderers; the board's own has no such base. */
export const rendererSheets = readdirSync(MODELERS)
  .filter((modeler) => modeler !== "board")
  .map((modeler) => join(MODELERS, modeler, "packages/renderer/src/assets"))
  .filter((assets) => existsSync(assets))
  .flatMap((assets) =>
    readdirSync(assets)
      .filter((file) => file.endsWith(".css"))
      .map((file) => join(assets, file)),
  );

export const importsOf = (sheet: string): string[] =>
  [...readFileSync(sheet, "utf8").matchAll(/@import\s+"([^"]+)"/g)].map((match) => match[1]!);

export const caughtByBase = (specifier: string): boolean =>
  cssBaseAliases.some(({ find }) => find.test(specifier));
