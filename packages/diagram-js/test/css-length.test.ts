import { describe, expect, it } from "vitest";
import { CssLength } from "../src/index.js";

describe("CssLength", () => {
  it("counts a number in pixels and keeps a string as it is", () => {
    expect(CssLength.of(640)).toBe("640px");
    expect(CssLength.of(0.5)).toBe("0.5px");
    expect(CssLength.of("100%")).toBe("100%");
    expect(CssLength.of("calc(100vh - 2rem)")).toBe("calc(100vh - 2rem)");
  });
});
