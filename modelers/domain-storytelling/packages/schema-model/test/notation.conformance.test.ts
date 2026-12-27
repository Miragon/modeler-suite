import { notationConformanceCases } from "@miragon/modeler-api/conformance";
import { describe, it } from "vitest";
import { domainStorytellingNotation } from "../src/notation/index.js";

describe("the Domain Storytelling notation", () => {
  for (const notationCase of notationConformanceCases()) {
    it(`notation conformance: ${notationCase.name}`, () =>
      notationCase.run(domainStorytellingNotation));
  }
});
