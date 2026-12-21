import { describe, expect, it } from "vitest";
import { testNotation } from "./notation.js";

describe("ConfluenceNotation", () => {
  it("writes each finding as an agent reads it: its place, message and text", () => {
    const notation = testNotation({
      findings: () => [
        { code: "line-unknown", severity: "error", line: 3, message: "not an element" },
        {
          code: "colour-unknown",
          severity: "warning",
          line: 5,
          column: 7,
          message: "no such colour",
          text: "color mauve",
        },
      ],
    });

    expect(notation.findings("any text")).toEqual([
      "line 3: not an element",
      "line 5, column 7: no such colour (color mauve)",
    ]);
  });

  it("takes the notation's own refusals over its findings", () => {
    const notation = testNotation(
      {
        findings: () => [{ code: "line-unknown", severity: "error", line: 1, message: "ignored" }],
      },
      (text) => (text === "" ? [] : [`refused: ${text}`]),
    );

    expect(notation.findings("")).toEqual([]);
    expect(notation.findings("x")).toEqual(["refused: x"]);
  });

  it("starts a new model with the example in it", () => {
    const notation = testNotation({
      newModelText: (title) => `title ${title}\n`,
      withExampleInserted: (text) => `${text}example\n`,
    });

    expect(notation.newModelText("Orders")).toBe("title Orders\nexample\n");
  });
});
