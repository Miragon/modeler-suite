import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { documentIssues, parseDocumentJSON, serializeDocument } from "../src/index.js";

const formatPage = new URL("../../../../../docs/modelers/value-chain/format.md", import.meta.url);

const examples = [...readFileSync(formatPage, "utf8").matchAll(/^```vc\n([\s\S]*?)^```$/gm)].map(
  (match, index) => ({ name: `example ${index + 1}`, text: match[1]! }),
);

/** Readers copy the format page's examples into their files: each must load as written. */
describe("the format page on the docs site", () => {
  it("shows ```vc examples", () => {
    expect(examples.length).toBeGreaterThanOrEqual(2);
  });

  it.each(examples)("$name is valid and canonical", ({ text }) => {
    expect(documentIssues(JSON.parse(text))).toEqual([]);
    expect(serializeDocument(parseDocumentJSON(text))).toBe(text);
  });
});
