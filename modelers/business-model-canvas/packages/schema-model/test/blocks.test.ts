import { describe, expect, test } from "vitest";
import { blockIdOf } from "../src/index.js";

describe("block ids", () => {
  test("a field names a building block, or none", () => {
    expect(blockIdOf("channels")).toBe("channels");
    expect(blockIdOf("channel")).toBeUndefined();
    expect(blockIdOf("toString")).toBeUndefined();
  });
});
