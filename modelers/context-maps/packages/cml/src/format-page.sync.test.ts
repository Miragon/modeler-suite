// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ContextMap, parseDocument, parseDocumentText } from "@miragon/context-maps-schema-model";
import { parseCml } from "./parser.js";
import { serializeCml } from "./serializer.js";

const formatPageText = readFileSync(
  new URL("../../../../../docs/modelers/context-maps/format.md", import.meta.url),
  "utf8",
);

function blocksTagged(tag: string): string[] {
  return [...formatPageText.matchAll(new RegExp(`^\`\`\`${tag}\\n([\\s\\S]*?)^\`\`\`$`, "gm"))].map(
    (match) => match[1]!,
  );
}

const cmlTexts = blocksTagged("cml").map((text, index) => ({ name: `CML ${index + 1}`, text }));

/** The page's CML imports cleanly, and its export example is what the export writes. */
describe("the format page on the docs site", () => {
  it("shows ```cml texts", () => {
    expect(cmlTexts.length).toBeGreaterThanOrEqual(1);
  });

  it.each(cmlTexts)("$name imports without a finding and is stable on export", ({ text }) => {
    const { document, diagnostics } = parseCml(text);
    expect(diagnostics).toEqual([]);
    const parsed = parseDocument(document);
    if (!parsed.ok) throw new Error(parsed.error);
    expect(ContextMap.of(parsed.document).validate()).toEqual({ errors: [], warnings: [] });
    const exportedOnce = serializeCml(parsed.document);
    expect(serializeCml(parseCml(exportedOnce).document)).toBe(exportedOnce);
  });

  it("imports its first CML text into the map it describes", () => {
    const { document } = parseCml(cmlTexts[0]!.text);
    expect(document.title).toBe("InsuranceContextMap");
    expect(document.contexts).toHaveLength(4);
    expect(document.relationships).toHaveLength(3);
  });

  it("shows the CML export of its first map", () => {
    const firstMap = parseDocumentText(blocksTagged("cm")[0]!);
    if (!firstMap.ok) throw new Error(firstMap.error);
    expect(cmlTexts.map(({ text }) => text)).toContain(serializeCml(firstMap.document));
  });
});
