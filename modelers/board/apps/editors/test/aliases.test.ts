import { describe, expect, it } from "vitest";
import { esbuildAlias, sourceAliases } from "../build/aliases.mjs";
import { MODELERS } from "./support/suite-sheets.js";

/**
 * The other modelers from their sources (`build/aliases.mjs`): the order of its list, the sheets
 * it maps, and the same list for esbuild. Its list against the suite's packages is held in
 * `build-helpers.sync.test.ts`, against the tsconfig's paths in `aliases.sync.test.ts`.
 */

describe("sourceAliases", () => {
  // A bundler takes the first entry that starts the import, so a subpath after its package would
  // be read as a file below the package's src/index.ts.
  it("puts every subpath of a package before the package", () => {
    const finds = sourceAliases.map(({ find }) => find);
    const late = finds.filter((find, index) =>
      finds.slice(0, index).some((earlier) => find.startsWith(`${earlier}/`)),
    );
    expect(late).toEqual([]);
  });

  it("maps every renderer's sheet to its source, and the board host's", () => {
    const sheets = Object.fromEntries(
      sourceAliases
        .filter(({ find }) => find.endsWith(".css"))
        .map(({ find, replacement }) => [find, replacement.slice(MODELERS.length)]),
    );
    expect(sheets).toMatchObject({
      "@miragon/wardley-renderer/assets/wardley.css":
        "wardley-maps/packages/renderer/src/assets/wardley.css",
      "@miragon/event-storming-renderer/assets/event-storming.css":
        "event-storming/packages/renderer/src/assets/event-storming.css",
      "@miragon/team-topologies-renderer/assets/team-topologies.css":
        "team-topologies/packages/renderer/src/assets/team-topologies.css",
      "@miragon/context-maps-renderer/assets/context-maps.css":
        "context-maps/packages/renderer/src/assets/context-maps.css",
      "@miragon/value-chain-renderer/assets/value-chain.css":
        "value-chain/packages/renderer/src/assets/value-chain.css",
      "@miragon/c4-renderer/assets/c4.css": "c4/packages/renderer/src/assets/c4.css",
      "@miragon/business-model-canvas-renderer/assets/business-model-canvas.css":
        "business-model-canvas/packages/renderer/src/assets/business-model-canvas.css",
      "@miragon/board-renderer/assets/board.css": "board/packages/renderer/src/assets/board.css",
      "@miragon/board-host/assets/embed.css": "board/packages/host/src/assets/embed.css",
    });
  });

  it("is the same list for esbuild, as a record", () => {
    expect(Object.entries(esbuildAlias)).toEqual(
      sourceAliases.map(({ find, replacement }) => [find, replacement]),
    );
  });
});
