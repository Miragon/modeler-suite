import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NOT_ON_THE_BOARD, sourceAliases } from "../build/aliases.mjs";
import { prebundle } from "../build/prebundle.mjs";
import {
  caughtByBase,
  EDITORS,
  importsOf,
  MODELERS,
  rendererSheets,
} from "./support/suite-sheets.js";

/**
 * The three build helpers every bundler config of the board takes (Vitest, the web app's Vite,
 * later esbuild) against the suite they read: the other modelers' packages, the modules this
 * workspace resolves, and the renderer sheets with their base. What each helper does on its own
 * is held in the test named after it (`aliases`, `prebundle`, `css-base`).
 */

/** every package of every modeler on the board but an operations package, which no app bundles */
const packageFolders = readdirSync(MODELERS)
  .filter((modeler) => !NOT_ON_THE_BOARD.includes(modeler))
  .map((modeler) => join(MODELERS, modeler, "packages"))
  .filter((packages) => existsSync(packages))
  .flatMap((packages) =>
    readdirSync(packages)
      .filter((name) => name !== "operations")
      .map((name) => join(packages, name)),
  )
  .filter((folder) => existsSync(join(folder, "package.json")));

const nameOf = (folder: string): string =>
  (JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as { name: string }).name;

describe("sourceAliases", () => {
  it("names no package of a modeler the board does not carry", () => {
    expect(NOT_ON_THE_BOARD.length).toBeGreaterThan(0);
    const strangers = sourceAliases.filter(({ replacement }) =>
      NOT_ON_THE_BOARD.some((modeler) => replacement.startsWith(join(MODELERS, modeler, "/"))),
    );
    expect(strangers).toEqual([]);
  });

  it("names every package of every modeler an app can bundle, as its src/index.ts", () => {
    expect(packageFolders.length).toBeGreaterThanOrEqual(25);
    for (const folder of packageFolders) {
      const entry = sourceAliases.find(({ find }) => find === nameOf(folder));
      expect(entry?.replacement, folder).toBe(join(folder, "src/index.ts"));
      expect(existsSync(entry!.replacement), entry!.replacement).toBe(true);
    }
  });

  it("names each package once, and nothing that is no package of a modeler", () => {
    const finds = sourceAliases.map(({ find }) => find);
    expect(new Set(finds).size).toBe(finds.length);
    const names = packageFolders.map(nameOf);
    const strangers = finds.filter(
      (find) => !names.some((name) => find === name || find.startsWith(`${name}/`)),
    );
    expect(strangers).toEqual([]);
  });
});

describe("prebundle", () => {
  const require = createRequire(join(EDITORS, "build/prebundle.mjs"));

  // An entry Vite cannot resolve is a warning on every start and a module it pre-bundles late.
  // A package with no export for `require` (`@miragon/bpmn-modeler`) is resolved as an import.
  it("names only modules this workspace can resolve", () => {
    const resolves = (resolve: (specifier: string) => string, specifier: string): boolean => {
      try {
        resolve(specifier);
        return true;
      } catch {
        return false;
      }
    };
    const unresolved = prebundle.filter(
      (specifier) =>
        !resolves(require.resolve, specifier) &&
        !resolves((one) => import.meta.resolve(one), specifier),
    );
    expect(unresolved).toEqual([]);
  });
});

describe("the shared sheet base", () => {
  it("finds the seven renderer sheets", () => {
    expect(rendererSheets).toHaveLength(7);
  });

  it("catches the two base imports of every renderer sheet, and its tokens not", () => {
    for (const sheet of rendererSheets) {
      const imports = importsOf(sheet);
      expect(imports.filter(caughtByBase), sheet).toEqual([
        "diagram-js/assets/diagram-js.css",
        "../theme/cd-canvas.css",
      ]);
      expect(
        imports.filter((specifier) => !caughtByBase(specifier)),
        sheet,
      ).toEqual(["../theme/cd-tokens.generated.css"]);
    }
  });
});
