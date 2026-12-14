import { expect } from "vitest";
import { parseDSL, parseDSLWithDiagnostics, serializeDSL } from "../../src/index.js";

/**
 * Some lines reach `rawPassthrough` without a diagnostic (comments, a url definition no element
 * references), so an empty diagnostics list alone does not prove an example is fully understood.
 * Comments are the only legitimate passthrough content in an example.
 */
function nonCommentPassthrough(text: string): string[] {
  const leftovers: string[] = [];
  let insideBlockComment = false;
  for (const entry of parseDSL(text).rawPassthrough ?? []) {
    const trimmed = entry.trim();
    if (insideBlockComment) {
      if (trimmed.includes("*/")) insideBlockComment = false;
      continue;
    }
    if (trimmed.startsWith("//")) continue;
    if (trimmed.startsWith("/*")) {
      insideBlockComment = !trimmed.includes("*/", 2);
      continue;
    }
    leftovers.push(entry);
  }
  return leftovers;
}

/** An example parses without a finding and reaches a fixed point after one serialization. */
export function expectCleanRoundTrip(text: string): void {
  expect(parseDSLWithDiagnostics(text).diagnostics).toEqual([]);
  expect(nonCommentPassthrough(text), "statements the parser did not understand").toEqual([]);
  const serializedOnce = serializeDSL(parseDSL(text));
  expect(serializeDSL(parseDSL(serializedOnce))).toBe(serializedOnce);
}
