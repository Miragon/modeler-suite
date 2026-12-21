/// <reference types="node" />
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { DocumentParser } from "./schema.js";
import type { TtDocument } from "./types.js";
import { Topology } from "./topology.js";

interface CheckerModule {
  checkDocument(input: unknown): { errors: unknown[]; warnings: unknown[] };
}

const sourceDirectory = dirname(fileURLToPath(import.meta.url));
const formatPage = join(sourceDirectory, "../../../../../docs/modelers/team-topologies/format.md");
const checkerPath = join(
  sourceDirectory,
  "../../../plugins/team-topologies-modeler/skills/tt-format/scripts/check.mjs",
);
const checker = (await import(pathToFileURL(checkerPath).href)) as CheckerModule;

const examples = [...readFileSync(formatPage, "utf8").matchAll(/^```tt\n([\s\S]*?)^```$/gm)].map(
  (match, index) => ({ name: `example ${index + 1}`, text: match[1]! }),
);

function readDocument(text: string): TtDocument {
  const result = new DocumentParser(JSON.parse(text)).result();
  if (!result.ok) throw new Error(result.error);
  return result.document;
}

/** Readers copy the format page's examples into their files: each must open as written. */
describe("the format page on the docs site", () => {
  it("shows ```tt examples", () => {
    expect(examples.length).toBeGreaterThanOrEqual(2);
  });

  it.each(examples)("$name opens, passes the skill's checker and is canonical", ({ text }) => {
    const document = readDocument(text);
    const { errors, warnings } = checker.checkDocument(JSON.parse(text));
    expect({ errors, warnings }).toEqual({ errors: [], warnings: [] });
    expect(Topology.of(document).text()).toBe(text);
  });
});
