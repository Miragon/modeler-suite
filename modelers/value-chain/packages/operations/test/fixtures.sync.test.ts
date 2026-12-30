/**
 * The fixtures are a byte copy of designIQ's, chosen by what the copied tests declare: the engine's
 * inputs, the reading's input and its goldens. A file no list names is one nobody reads.
 * Of fixtures/engine-out/, engine.test.ts holds the examples' names and layout.test.ts the layouts';
 * that it holds nothing else is held here.
 */
import { readdirSync } from "node:fs";
import { join, posix, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

import { INPUTS as ENGINE_INPUTS } from "./engine-value-chain-inputs.js";
import { GOLDENS, INPUTS as READING_INPUTS } from "./reading-value-chain-inputs.js";

/** what engine.test.ts and layout.test.ts list of fixtures/engine-out/ */
const ENGINE_OUT =
  /^fixtures\/engine-out\/value-chain\/(example-\d+|(tidy|redraw|repair)-[^/]+)\.vc\.json$/;
const TEST = fileURLToPath(new URL(".", import.meta.url));

it("holds the fixtures the copied tests declare and no other", () => {
  const found = readdirSync(join(TEST, "fixtures"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(TEST, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .filter((path) => !ENGINE_OUT.test(path));
  const declared = [
    ...ENGINE_INPUTS.map((name) => `fixtures/engine-in/value-chain/${name}`),
    ...READING_INPUTS.map((path) => posix.normalize(path)),
    ...GOLDENS.map((name) => `fixtures/reading-out/value-chain/${name}`),
  ];
  expect(found.sort()).toEqual(declared.sort());
});
