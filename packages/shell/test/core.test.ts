import { describe, expect, it } from "vitest";
import * as core from "../src/core.js";

describe("the entry @miragon/modeler-shell/core", () => {
  it("no longer exports legendStartsOpen, removed in 0.7", () => {
    expect(core).not.toHaveProperty("legendStartsOpen");
  });
});
