import { describe, expect, it } from "vitest";
import { CanvasReading } from "../src/canvas-reading.js";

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
});
