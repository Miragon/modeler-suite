import { describe, it } from "vitest";
import { registerNotationConformance } from "@miragon/modeler-api/conformance";
import { eventStormingNotation } from "../src/notation/index.js";

describe("the Event Storming notation", () => {
  registerNotationConformance(eventStormingNotation, it);
});
