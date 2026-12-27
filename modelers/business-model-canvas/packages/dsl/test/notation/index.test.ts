import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { registerNotationConformance } from "@miragon/modeler-api/conformance";
import { parseText } from "../../src/index.js";
import { businessModelCanvasNotation as notation } from "../../src/notation/index.js";

const CANVAS = [
  "version: 1",
  "canvas:",
  "  title: Tea shop",
  "customer-segments:",
  "  items:",
  "    - id: commuters",
  "      text: Commuters",
  "value-propositions:",
  "  items:",
  "    - id: fast",
  "      text: Tea in a minute",
  "    - id: fresh",
  "      text: Fresh leaves",
].join("\n");

describe("the Business Model Canvas notation", () => {
  registerNotationConformance(notation, it);

  it("bundles example/miragon.bmc unchanged", () => {
    expect(notation.exampleText).toBe(
      readFileSync(new URL("../../../../example/miragon.bmc", import.meta.url), "utf8"),
    );
  });

  it("names the building blocks with their stickies, in reading order", () => {
    expect(notation.outline(CANVAS).sections).toEqual([
      { title: "Value Propositions", lines: ["Tea in a minute", "Fresh leaves"] },
      { title: "Customer Segments", lines: ["Commuters"] },
    ]);
    expect(notation.findings(CANVAS)).toEqual([]);
  });

  it("reports an error that keeps the text from opening", () => {
    expect(notation.findings("canvas: [unclosed")).toEqual([
      expect.objectContaining({ code: "yaml-unreadable", severity: "error", line: 1 }),
    ]);
  });

  it("reports a block the canvas does not know, whose stickies it would not show", () => {
    const misspelt = CANVAS.replace("customer-segments:", "customer-segment:");
    expect(notation.findings(misspelt)).toEqual([
      {
        code: "block-unknown",
        severity: "warning",
        line: 5,
        column: 3,
        endLine: 8,
        endColumn: 1,
        message: "customer-segment: No building block of the canvas; kept as it is.",
      },
    ]);
  });

  it("reports a comment, which the next save of the canvas drops", () => {
    expect(notation.findings(`${CANVAS}\n# a comment`)).toEqual([
      expect.objectContaining({
        code: "comment-ignored",
        line: 14,
        column: 1,
        endLine: 14,
        endColumn: 12,
        message: expect.stringContaining("Comments are not kept"),
      }),
    ]);
  });

  it("reads an empty text, and the example, without findings", () => {
    expect(notation.findings("")).toEqual([]);
    expect(notation.findings(notation.exampleText)).toEqual([]);
  });

  it("inserts the example after the canvas's own stickies, with free ids, keeping its title", () => {
    const inserted = notation.withExampleInserted(
      ["version: 1", "canvas:", "  title: Tea shop", "channels:", "  items:"]
        .concat(["    - id: workshops", "      text: Tea tastings", ""])
        .join("\n"),
    );
    const { document, diagnostics } = parseText(inserted);
    expect(diagnostics).toEqual([]);
    expect(notation.outline(inserted).sections[0]).toEqual({
      title: "Key Partners",
      lines: ["bpmn.io community", "Orca team"],
    });
    const channels = document.blocks.find((block) => block.blockId === "channels")!;
    expect(channels.items.map((sticky) => sticky.id)).toEqual([
      "workshops",
      "orca-catalog",
      "vscode-marketplace",
      "workshops-2",
    ]);
    expect(inserted.startsWith("version: 1\ncanvas:\n  title: Tea shop\n")).toBe(true);
  });

  it("leaves a text that is no canvas as it is, and makes a blank one the example", () => {
    expect(notation.withExampleInserted("canvas: [unclosed")).toBe("canvas: [unclosed");
    expect(notation.withExampleInserted(" \n")).toBe(notation.exampleText);
  });
});
