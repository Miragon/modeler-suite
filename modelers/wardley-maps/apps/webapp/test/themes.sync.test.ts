import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";
import { WARDLEY_THEMES } from "@miragon/wardley-renderer/themes";

/** Every place a host of this modeler hands the shell the modes it may show. */
const THEME_READERS = [
  "apps/webapp/vite.config.ts",
  "apps/ide-editor/src/editor.ts",
  "apps/vscode/src/mapEditorOptions.ts",
];

function themesPassedIn(path: string): string[] {
  const source = readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
  return [...source.matchAll(/\bthemes:\s*([^,}\n]+)/g)].map((match) => match[1]!.trim());
}

describe("the notation's themes", () => {
  it("are light only, until the Miragon modelers turn dark together", () => {
    expect(wardleyNotation.themes).toEqual(["light"]);
  });

  it("are the renderer's WARDLEY_THEMES", () => {
    expect(WARDLEY_THEMES).toBe(wardleyNotation.themes);
  });

  it.each(THEME_READERS)(
    "are the one list %s passes on: one map, one look in every host",
    (path) => {
      const lists = themesPassedIn(path);
      expect(lists.length).toBeGreaterThan(0);
      expect(new Set(lists)).toEqual(new Set(["wardleyNotation.themes"]));
    },
  );
});
