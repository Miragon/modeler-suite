import { describe, expect, it } from "vitest";
import { randomIdSuffix } from "../src/index.js";

describe("randomIdSuffix", () => {
  it("draws lowercase letters and digits of the fixed length", () => {
    for (let draw = 0; draw < 50; draw += 1) {
      expect(randomIdSuffix()).toMatch(/^[0-9a-z]{8}$/);
    }
  });
});
