import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { bmcBlocks, expectCanonicalExample } from "./support/bmc-examples.js";

const formatPage = new URL(
  "../../../../../docs/modelers/business-model-canvas/format.md",
  import.meta.url,
);

const examples = bmcBlocks(readFileSync(formatPage, "utf8")).map((text, index) => ({
  name: `example ${index + 1}`,
  text,
}));

/** Readers copy the format page's examples into their canvases: each must read as written. */
describe("the format page on the docs site", () => {
  test("shows ```bmc examples", () => {
    expect(examples.length).toBeGreaterThanOrEqual(2);
  });

  test.each(examples)("$name parses without findings, validates and is canonical", ({ text }) => {
    expectCanonicalExample(text);
  });
});
