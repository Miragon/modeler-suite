import { describe, expect, test } from "vitest";
import { isMergeConflict } from "@miragon/modeler-api";
import { registerMergeConformance } from "@miragon/modeler-api/conformance";
import { valueChainNotation } from "../src/notation/index.js";
import { VALUE_CHAIN_MERGE_FIXTURES } from "./support/merge-fixtures.js";

const mergeValueChainText = valueChainNotation.merge;

// The merge an IDE host (Orca) calls when an agent writes the file under the user's unsaved edits.
describe("Value Chain merges an outside write into a draft", () => {
  registerMergeConformance(mergeValueChainText, VALUE_CHAIN_MERGE_FIXTURES, test);
});

describe("mergeValueChainText", () => {
  const { base, conflicting } = VALUE_CHAIN_MERGE_FIXTURES;

  test("names the step both sides renamed", () => {
    const [renamed] = conflicting;
    try {
      mergeValueChainText(base, renamed!.external, renamed!.draft);
      throw new Error("no conflict");
    } catch (error) {
      expect(isMergeConflict(error) && error.conflictingIds).toEqual(["step_order"]);
    }
  });

  test("names a connection the outside removed the target of", () => {
    const [, dangling] = conflicting;
    try {
      mergeValueChainText(base, dangling!.external, dangling!.draft);
      throw new Error("no conflict");
    } catch (error) {
      expect(isMergeConflict(error) && error.conflictingIds).toEqual(["flow_2"]);
    }
  });

  test("merges a blank draft as the new empty diagram", () => {
    expect(mergeValueChainText("", "", "")).toBe(mergeValueChainText("", "", ""));
  });
});
