import { describe, expect, it } from "vitest";
import { parseDSLWithDiagnostics } from "../src/index.js";
import { wardleyNotation } from "../src/notation/index.js";

describe("the Wardley Maps notation", () => {
  it("starts a new map with the example under no title of its own", () => {
    const inserted = wardleyNotation.withExampleInserted("");
    expect(inserted).not.toMatch(/^title /m);
    expect(parseDSLWithDiagnostics(inserted).diagnostics).toEqual([]);
  });

  describe("withExampleInserted", () => {
    const { exampleText: EXAMPLE_MAP, withExampleInserted } = wardleyNotation;
    const EMPTY_MAP = wardleyNotation.newModelText("New map");

    it("keeps the title of a new map, so the map has one title line (guide §13.5)", () => {
      const text = withExampleInserted(EMPTY_MAP);
      expect(text.match(/^title /gm)).toEqual(["title "]);
      expect(text.startsWith(EMPTY_MAP)).toBe(true);
      const { map, diagnostics } = parseDSLWithDiagnostics(text);
      expect(diagnostics).toEqual([]);
      expect(map.config.title).toBe("New map");
      expect(map.elements.length).toBe(parseDSLWithDiagnostics(EXAMPLE_MAP).map.elements.length);
    });

    it("keeps comments, other config lines and the line break style", () => {
      const document = "title Strategy\r\n// draft\r\nsize [1440, 900]";
      const text = withExampleInserted(document);
      expect(text.startsWith("title Strategy\r\n// draft\r\nsize [1440, 900]\r\nanchor")).toBe(
        true,
      );
      expect(text).not.toMatch(/[^\r]\n/);
    });

    it("fills a blank document with the elements only", () => {
      expect(withExampleInserted("")).toBe(EXAMPLE_MAP.replace(/^title [^\n]*\n/, ""));
    });
  });
});
