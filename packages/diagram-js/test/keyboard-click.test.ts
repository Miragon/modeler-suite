import { describe, expect, it } from "vitest";
import { isKeyboardClick } from "../src/index.js";

describe("isKeyboardClick", () => {
  it("tells a click without a pointer from one with", () => {
    expect(isKeyboardClick(new MouseEvent("click", { detail: 0 }))).toBe(true);
    expect(isKeyboardClick(new MouseEvent("click", { detail: 1 }))).toBe(false);
    expect(isKeyboardClick(new KeyboardEvent("keydown"))).toBe(false);
  });
});
