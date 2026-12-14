import { describe, expect, it } from "vitest";
import { CanvasReading } from "../src/canvas-reading.js";
import { confluenceNotation } from "../src/notation.js";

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

describe("CanvasReading", () => {
  it("names the building blocks with their stickies, in reading order", () => {
    const reading = new CanvasReading(CANVAS);
    expect(reading.outline().sections).toEqual([
      { title: "Value Propositions", lines: ["Tea in a minute", "Fresh leaves"] },
      { title: "Customer Segments", lines: ["Commuters"] },
    ]);
    expect(reading.findings()).toEqual([]);
  });

  it("reports an error that keeps the text from opening", () => {
    expect(new CanvasReading("canvas: [unclosed").findings()).not.toEqual([]);
  });

  it("reports a block the canvas does not know, whose stickies it would not show", () => {
    const misspelt = CANVAS.replace("customer-segments:", "customer-segment:");
    expect(new CanvasReading(misspelt).findings()).toEqual([
      expect.stringContaining("No building block of the canvas"),
    ]);
  });

  it("reports a comment, which the next save of the canvas drops", () => {
    expect(new CanvasReading(`${CANVAS}\n# a comment`).findings()).toEqual([
      expect.stringContaining("Comments are not kept"),
    ]);
  });

  it("reads an empty text, and a new canvas's example, without findings", () => {
    expect(new CanvasReading("").findings()).toEqual([]);
    expect(new CanvasReading(confluenceNotation.exampleText).findings()).toEqual([]);
  });
});
