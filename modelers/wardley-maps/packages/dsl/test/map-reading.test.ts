import { describe, expect, it } from "vitest";
import { wardleyNotation } from "../src/notation/index.js";

const MAP = [
  "title Tea Shop",
  "anchor Business [0.95, 0.63]",
  "component Cup of Tea [0.79, 0.61]",
  "component Kettle [0.43, 0.10]",
  "component Power [0.1, 0.9]",
  "Business -> Cup of Tea",
  "Cup of Tea -> Kettle",
].join("\n");

const sectionsOf = (text: string) =>
  Object.fromEntries(
    wardleyNotation.outline(text).sections.map((section) => [section.title, section.lines]),
  );

describe("the Wardley Maps notation", () => {
  it("outlines the anchors, the components by evolution stage and the dependencies", () => {
    expect(wardleyNotation.outline(MAP).sections).toEqual([
      { title: "Anchors", lines: ["Business"] },
      {
        title: "Components by evolution",
        lines: ["Genesis: Kettle", "Product / Rental: Cup of Tea", "Commodity / Utility: Power"],
      },
      { title: "Dependencies", lines: ["Business → Cup of Tea", "Cup of Tea → Kettle"] },
    ]);
  });

  it("reports a line the parser cannot read as a warning with its code", () => {
    expect(wardleyNotation.findings(`${MAP}\ncomponent Broken [x, y]`)).toEqual([
      expect.objectContaining({ line: 8, severity: "warning", code: "line-unreadable" }),
    ]);
  });

  it("names the stages by the map's own evolution labels", () => {
    const sections = sectionsOf(`${MAP}\nevolution Novel->Emerging->Good->Best`);
    expect(sections["Components by evolution"]).toEqual([
      "Novel: Kettle",
      "Good: Cup of Tea",
      "Best: Power",
    ]);
  });

  it("lists dependencies only, not the flows between components", () => {
    expect(sectionsOf(`${MAP}\nKettle +> Power`)["Dependencies"]).toEqual([
      "Business → Cup of Tea",
      "Cup of Tea → Kettle",
    ]);
  });
});
