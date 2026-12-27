import { describe, expect, it } from "vitest";
import { ModelId } from "../src/core/index.js";

describe("ModelId", () => {
  it("refuses an id with a space or a slash, which no Confluence content id has", () => {
    expect(ModelId.of("360469").value).toBe("360469");
    expect(() => ModelId.of("a b")).toThrow();
    expect(() => ModelId.of("../x")).toThrow();
  });
});
