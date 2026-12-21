import { describe, expect, it } from "vitest";
import { TextWidth } from "../src/index.js";

const FONT = { family: "Geist, sans-serif", size: 10, weight: 600 } as const;

describe("TextWidth", () => {
  it("writes the CSS font shorthand", () => {
    expect(TextWidth.cssFont(FONT)).toBe("600 10px Geist, sans-serif");
    expect(TextWidth.cssFont({ ...FONT, weight: "bold" })).toBe("bold 10px Geist, sans-serif");
  });

  it("estimates 0.58 of the size per UTF-16 unit where there is no canvas", () => {
    const width = new TextWidth();
    expect(width.of("abcd", FONT)).toBeCloseTo(4 * 10 * 0.58);
    expect(width.of("", FONT)).toBe(0);
    expect(width.of("😀", FONT)).toBeCloseTo(2 * 10 * 0.58);
  });
});
