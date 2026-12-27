import { describe, it, expect } from "vitest";
import { expectCleanRoundTrip } from "./support/clean-round-trip.js";
import { collectMapFiles, collectMarkdownExamples, pluginRoot } from "./support/plugin-examples.js";

const markdownExamples = collectMarkdownExamples();
const mapFiles = collectMapFiles();

/**
 * Drift guard for the Claude Code plugin: Claude copies the skills' ```owm examples and the
 * shipped .wmap files verbatim into maps the Wardley Maps Modeler then renders. A snippet the
 * parser rejects, silently drops or rewrites would teach Claude broken syntax, so every example
 * must parse cleanly and survive a serialize round-trip unchanged.
 */
describe("skill examples", () => {
  it("finds at least one ```owm block and one map file (guards against a silently empty suite)", () => {
    expect(markdownExamples.length, `\`\`\`owm blocks under ${pluginRoot}`).toBeGreaterThan(0);
    expect(mapFiles.length, `.wmap/.owm files under ${pluginRoot}`).toBeGreaterThan(0);
  });

  it.each(markdownExamples)("owm block $name", ({ text }) => {
    expectCleanRoundTrip(text);
  });

  it.each(mapFiles)("map file $name", ({ text }) => {
    expectCleanRoundTrip(text);
  });
});
