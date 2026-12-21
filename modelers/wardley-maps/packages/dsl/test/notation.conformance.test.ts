import { it, describe } from "vitest";
import {
  registerMergeConformance,
  registerNotationConformance,
} from "@miragon/modeler-api/conformance";
import { wardleyNotation } from "../src/notation/index.js";
import { OWM_MERGE_FIXTURES } from "./support/merge-fixtures.js";

describe("the Wardley Maps notation", () => {
  registerNotationConformance(wardleyNotation, it);
});

// The merge an IDE host (Orca) calls when an agent writes the file under the user's unsaved edits.
describe("Wardley Maps merges an outside write into a draft", () => {
  registerMergeConformance(wardleyNotation.merge, OWM_MERGE_FIXTURES, it);
});
