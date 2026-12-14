import { expect } from "vitest";
import { validateDocument } from "@miragon/business-model-canvas-schema-model";
import { parseText, serializeText } from "../../src/index.js";

/** The ```bmc blocks of a Markdown file. */
export function bmcBlocks(markdown: string): string[] {
  return [...markdown.matchAll(/^```bmc\n([\s\S]*?)^```$/gm)].map((match) => match[1]!);
}

/** A documented example parses without findings, validates and is exactly what the modeler writes. */
export function expectCanonicalExample(text: string): void {
  const { document, diagnostics } = parseText(text);
  expect(diagnostics).toEqual([]);
  expect(() => validateDocument(document)).not.toThrow();
  expect(serializeText(document)).toBe(text);
}
