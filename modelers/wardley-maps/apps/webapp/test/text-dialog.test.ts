import { describe, expect, it } from "vitest";
import { TextDialogFactory } from "../src/text-dialog.js";

describe("lineStartOffset (a diagnostic jumps to its line)", () => {
  const text = "title A\ncomponent B [0.5, 0.5]\nB -> C";

  it("finds the start of each line", () => {
    expect(TextDialogFactory.lineStartOffset(text, 1)).toBe(0);
    expect(TextDialogFactory.lineStartOffset(text, 2)).toBe(8);
    expect(text.slice(TextDialogFactory.lineStartOffset(text, 3))).toBe("B -> C");
  });

  it("clamps lines past the end", () => {
    expect(TextDialogFactory.lineStartOffset(text, 10)).toBe(text.length);
  });
});
