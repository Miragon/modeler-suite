import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseWorkspace, printCst } from "../src/index.js";

const formatPage = new URL("../../../../../docs/modelers/c4/format.md", import.meta.url);

const examples = [
  ...readFileSync(formatPage, "utf8").matchAll(/^```structurizr\n([\s\S]*?)^```$/gm),
].map((match, index) => ({ name: `example ${index + 1}`, text: match[1]! }));

/** Readers copy the format page's examples into their workspaces: each must read as written. */
describe("the format page on the docs site", () => {
  it("shows ```structurizr examples", () => {
    expect(examples.length).toBeGreaterThanOrEqual(2);
  });

  it.each(examples)("$name parses without a finding and round-trips byte for byte", ({ text }) => {
    const document = parseWorkspace(text);
    expect(document.diagnostics).toEqual([]);
    expect(document.ok).toBe(true);
    expect(printCst(document.cst)).toBe(text);
  });
});
