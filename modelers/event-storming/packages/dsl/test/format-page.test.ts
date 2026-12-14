import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseDSL, parseDSLWithDiagnostics, serializeDSL } from "../src/index.js";

const formatPage = new URL(
  "../../../../../docs/modelers/event-storming/format.md",
  import.meta.url,
);

const examples = [...readFileSync(formatPage, "utf8").matchAll(/^```storm\n([\s\S]*?)^```$/gm)].map(
  (match, index) => ({ name: `example ${index + 1}`, text: match[1]! }),
);

/** Readers copy the format page's examples into their boards: each must read as written. */
describe("the format page on the docs site", () => {
  it("shows ```storm examples", () => {
    expect(examples.length).toBeGreaterThanOrEqual(2);
  });

  it.each(examples)("$name parses cleanly and is written back unchanged", ({ text }) => {
    const { board, diagnostics } = parseDSLWithDiagnostics(text);
    expect(diagnostics).toEqual([]);
    expect(board.rawPassthrough, "lines the parser kept without reading them").toBeUndefined();
    expect(serializeDSL(parseDSL(text))).toBe(text);
  });
});
