import { describe, expect, it } from "vitest";
import { LazyCanvasContext } from "../src/index.js";

describe("LazyCanvasContext", () => {
  it("gives no context where the environment has no canvas", () => {
    expect(new LazyCanvasContext().get()).toBeNull();
  });
});
