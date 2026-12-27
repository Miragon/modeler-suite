import { describe, expect, it } from "vitest";
import { ImportFinding, ImportFindings } from "./import-findings.js";
import type { WebFinding } from "./types.js";
import { DefaultWebTexts } from "./texts.js";

const problemItems = (
  findings: readonly WebFinding[],
  hasElement: (elementId: string) => boolean,
) => findings.map((finding) => new ImportFinding(finding).problemItem(hasElement));

describe("ImportFinding.problemItem", () => {
  it("shows the place of a finding without a line, and the line where it has one", () => {
    const items = problemItems(
      [
        { message: "Its connector was dropped.", location: "“Why platform?”", elementId: "a" },
        { message: "Couldn't read this line.", line: 4, location: "“Ignored”" },
      ],
      () => true,
    );

    expect(items).toEqual([
      {
        severity: "warning",
        message: "Its connector was dropped.",
        location: "“Why platform?”",
        elementId: "a",
      },
      { severity: "warning", message: "Couldn't read this line.", location: "Line 4" },
    ]);
  });

  it("shows a finding's line and its text as the row's place", () => {
    const items = problemItems(
      [
        {
          message: "Couldn't read this line. It stays in the file unchanged.",
          line: 3,
          text: "event B [abc, 20]",
        },
        { message: "A drawing can’t be resized.", line: 9 },
        { severity: "error", message: "No title." },
      ],
      () => true,
    );

    expect(items).toEqual([
      {
        severity: "warning",
        message: "Couldn't read this line. It stays in the file unchanged.",
        location: "Line 3 · event B [abc, 20]",
      },
      { severity: "warning", message: "A drawing can’t be resized.", location: "Line 9" },
      { severity: "error", message: "No title." },
    ]);
  });

  it("keeps an element only while the document has it, so a click on the row can select it", () => {
    const items = problemItems(
      [
        { message: "“actor_a” is pinned to “x”, which isn’t on the board.", elementId: "actor_a" },
        { message: "The arrow has an end that isn’t on the board.", elementId: "arrow_1" },
      ],
      (elementId) => elementId === "actor_a",
    );

    expect(items.map((item) => item.elementId)).toEqual(["actor_a", undefined]);
    expect(items[1]).not.toHaveProperty("elementId");
    expect(items[0]).not.toHaveProperty("location");
  });
});

describe("ImportFinding.consoleLine", () => {
  it("writes a finding as the console reads it", () => {
    expect(
      new ImportFinding({ message: "Unknown kind.", line: 4, text: "evnt X" }).consoleLine(),
    ).toBe("Line 4: Unknown kind. (“evnt X”)");
    expect(new ImportFinding({ message: "Unknown kind." }).consoleLine()).toBe("Unknown kind.");
  });
});

describe("DefaultWebTexts.with", () => {
  const texts = new DefaultWebTexts("Event Storming board", "board").with();

  it("counts the warnings and names the pill (guide §9)", () => {
    expect(texts.importedWithProblems(1, "1 problem")).toBe(
      "Imported with 1 warning. Details under “1 problem” bottom left.",
    );
    expect(texts.importedWithProblems(2, "2 problems")).toBe(
      "Imported with 2 warnings. Details under “2 problems” bottom left.",
    );
  });

  it("speaks of the notation's document", () => {
    expect(texts.replaced).toBe("Board replaced");
    expect(texts.brokenLink).toBe(
      "Couldn't read the board in this link. Check that you copied the whole link.",
    );
    expect(texts.openFailed("x.storm", new Error("no"))).toBe(
      "Couldn't read “x.storm”. Check that it contains a valid Event Storming board.",
    );
    expect(texts.pictureNotExported("png")).toBe(
      "Couldn't export the board as PNG. Try again, or export it as SVG.",
    );
    expect(texts.pictureNotExported("svg")).toBe("Couldn't export the board as SVG. Try again.");
  });

  it("takes the app's own words over the defaults", () => {
    expect(
      new DefaultWebTexts("Wardley map", "map").with({ linkCopied: "Copied" }).linkCopied,
    ).toBe("Copied");
  });
});

describe("ImportFindings", () => {
  it("drops a finding whose element an edit removed, and keeps the rest", () => {
    const findings = new ImportFindings();
    const placed = new Set(["deleted", "kept"]);
    findings.imported(
      [
        { message: "Deleted since.", elementId: "deleted" },
        { message: "Still there.", elementId: "kept" },
        { message: "Never placed.", elementId: "unknown" },
        { message: "Nowhere." },
      ],
      (elementId) => placed.has(elementId),
    );

    placed.delete("deleted");
    const remaining = findings.remaining((elementId) => placed.has(elementId));
    expect(remaining.map(({ message }) => message)).toEqual([
      "Still there.",
      "Never placed.",
      "Nowhere.",
    ]);

    placed.add("deleted");
    expect(findings.remaining((elementId) => placed.has(elementId))).toHaveLength(4);
  });
});
