// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ContextMap } from "./context-map.js";
import { parseDocumentText } from "./schema.js";
import { serializeDocumentText } from "./serialize.js";

const formatPage = new URL("../../../../../docs/modelers/context-maps/format.md", import.meta.url);

const maps = [...readFileSync(formatPage, "utf8").matchAll(/^```cm\n([\s\S]*?)^```$/gm)].map(
  (match, index) => ({ name: `map ${index + 1}`, text: match[1]! }),
);

/** Readers copy the format page's maps into their files: each must open as written. */
describe("the format page on the docs site", () => {
  it("shows ```cm maps", () => {
    expect(maps.length).toBeGreaterThanOrEqual(2);
  });

  it.each(maps)("$name opens without a finding and is in canonical form", ({ text }) => {
    const parsed = parseDocumentText(text);
    if (!parsed.ok) throw new Error(parsed.error);
    expect(ContextMap.of(parsed.document).validate()).toEqual({ errors: [], warnings: [] });
    expect(serializeDocumentText(parsed.document)).toBe(text);
  });
});
