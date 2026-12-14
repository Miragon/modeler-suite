import { describe, expect, it } from "vitest";
import { MapReading } from "../src/map-reading.js";
import { confluenceNotation } from "../src/notation.js";

const MAP = [
  "title Tea Shop",
  "anchor Business [0.95, 0.63]",
  "component Cup of Tea [0.79, 0.61]",
  "component Kettle [0.43, 0.10]",
  "component Power [0.1, 0.9]",
  "Business -> Cup of Tea",
  "Cup of Tea -> Kettle",
].join("\n");

describe("MapReading", () => {
  it("names the anchors, the components by evolution stage and the dependencies", () => {
    const reading = new MapReading(MAP);
    expect(reading.anchors()).toEqual(["Business"]);
    expect(reading.stages()).toEqual([
      "Genesis: Kettle",
      "Product / Rental: Cup of Tea",
      "Commodity / Utility: Power",
    ]);
    expect(reading.dependencies()).toEqual(["Business → Cup of Tea", "Cup of Tea → Kettle"]);
    expect(reading.outline().sections.map((section) => section.title)).toEqual([
      "Anchors",
      "Components by evolution",
      "Dependencies",
    ]);
  });

  it("reports a line the parser cannot read", () => {
    expect(new MapReading(`${MAP}\ncomponent Broken [x, y]`).findings()).toEqual([
      expect.stringContaining("line 8:"),
    ]);
  });

  it("names the stages by the map's own evolution labels", () => {
    const reading = new MapReading(`${MAP}\nevolution Novel->Emerging->Good->Best`);
    expect(reading.stages()).toEqual(["Novel: Kettle", "Good: Cup of Tea", "Best: Power"]);
  });

  it("lists dependencies only, not the flows between components", () => {
    const reading = new MapReading(`${MAP}\nKettle +> Power`);
    expect(reading.dependencies()).toEqual(["Business → Cup of Tea", "Cup of Tea → Kettle"]);
  });

  it("starts a new map with the example under no title of its own", () => {
    expect(confluenceNotation.exampleText).not.toMatch(/^title /m);
    expect(new MapReading(confluenceNotation.exampleText).findings()).toEqual([]);
  });
});
