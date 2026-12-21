import { describe, expect, it } from "vitest";
import { notationConformanceCases } from "@miragon/modeler-api/conformance";
import { valueChainNotation } from "../src/notation/index.js";

describe("the Value Chain notation", () => {
  for (const notationCase of notationConformanceCases()) {
    it(`notation conformance: ${notationCase.name}`, () => notationCase.run(valueChainNotation));
  }

  it("names the value chain's files and themes", () => {
    expect(valueChainNotation).toMatchObject({
      id: "value-chain",
      fileSuffixes: [".vc", ".vc.json"],
      themes: ["light"],
    });
    expect(Object.isFrozen(valueChainNotation.themes)).toBe(true);
  });
});
