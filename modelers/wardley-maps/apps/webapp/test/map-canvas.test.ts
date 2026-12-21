// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import tokens from "@miragon/wardley-renderer/theme/cd-tokens.generated.json" with { type: "json" };
import { MapCanvas, PICTURE_BACKGROUND } from "../src/map-canvas.js";

describe("the web app's map canvas", () => {
  it("draws the PNG on the plot role of the tokens, as guide §10.7 asks of a notation with a plot", () => {
    expect(PICTURE_BACKGROUND.toUpperCase()).toBe(tokens.hell["--cd-ui-plot"].toUpperCase());
  });

  it("puts a parser finding's line and source below its message", () => {
    expect(
      MapCanvas.mapFindings([
        {
          message: 'Line 3: Unknown statement "compnent" ("compnent Typo [0.2, 0.2]")',
          line: 3,
          source: "compnent Typo [0.2, 0.2]",
        },
        { message: 'Line 9: Link: "Nowhere" not found', line: 9 },
        { message: 'Link: "Search" not found' },
      ]),
    ).toEqual([
      { message: 'Unknown statement "compnent"', line: 3, text: "compnent Typo [0.2, 0.2]" },
      { message: 'Link: "Nowhere" not found', line: 9, text: undefined },
      { message: 'Link: "Search" not found', line: undefined, text: undefined },
    ]);
  });

  it("selects no element: an edge with a missing endpoint is never drawn", () => {
    expect(
      MapCanvas.mapFindings([{ message: "Edge dep_1: endpoint missing.", elementId: "dep_1" }]),
    ).toEqual([{ message: "Edge dep_1: endpoint missing.", line: undefined, text: undefined }]);
  });
});

describe("isDefaultTitle", () => {
  it.each([[undefined], [""], ["  "], ["Untitled Map"], ["untitled map"], ["New map"]])(
    "takes %j for a title that names no map",
    (title) => {
      expect(MapCanvas.isDefaultTitle(title)).toBe(true);
    },
  );

  it("takes a title of the user's own for one", () => {
    expect(MapCanvas.isDefaultTitle("Tea Shop")).toBe(false);
  });
});

describe("describeWarning", () => {
  it("splits a DSL finding into line, message and source", () => {
    const row = MapCanvas.describeWarning({
      message: 'Line 7: Unknown statement "compnent" ("compnent Search [0.5, 0.5]")',
      line: 7,
      source: "compnent Search [0.5, 0.5]",
    });
    expect(row).toEqual({
      line: 7,
      message: 'Unknown statement "compnent"',
      source: "compnent Search [0.5, 0.5]",
    });
  });

  it("cuts only the source when the message quotes text in parentheses too", () => {
    const message =
      'Name "A->B" renamed to "A→B", because a name cannot hold link operators ("->", "+>", "+<", "+\'"), comment markers or a leading "{"';
    const source = "component A->B [0.5, 0.5]";
    expect(
      MapCanvas.describeWarning({ message: `Line 2: ${message} ("${source}")`, line: 2, source }),
    ).toEqual({ line: 2, message, source });
  });

  it("keeps importer warnings without a line as they are", () => {
    expect(MapCanvas.describeWarning({ message: 'Link: "Search" not found' })).toEqual({
      message: 'Link: "Search" not found',
    });
  });
});
