import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { expectCleanRoundTrip } from "./support/clean-round-trip.js";
import { extractOwmFences } from "./support/plugin-examples.js";

const formatPage = new URL("../../../../../docs/modelers/wardley-maps/format.md", import.meta.url);

const examples = extractOwmFences(readFileSync(formatPage, "utf8")).map((block) => ({
  name: `example at line ${block.startLine}`,
  text: block.text,
}));

/** Readers copy the format page's examples into their maps: each must read as written. */
describe("the format page on the docs site", () => {
  it("shows ```owm examples", () => {
    expect(examples.length).toBeGreaterThanOrEqual(4);
  });

  it.each(examples)("$name parses cleanly and round-trips", ({ text }) => {
    expectCleanRoundTrip(text);
  });
});
