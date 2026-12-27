import { describe, expect, it } from "vitest";
import * as shell from "../src/index.js";

describe("the entry @miragon/modeler-shell", () => {
  it("no longer exports legendStartsOpen, removed in 0.7", () => {
    expect(shell).not.toHaveProperty("legendStartsOpen");
  });
});
