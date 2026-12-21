import { describe, expect, it } from "vitest";
import { destroyedError } from "../src/index.js";

describe("destroyedError", () => {
  it("says the same words in every renderer", () => {
    expect(destroyedError().message).toBe("The modeler was destroyed.");
  });
});
