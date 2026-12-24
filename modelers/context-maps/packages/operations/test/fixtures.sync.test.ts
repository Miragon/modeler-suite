/**
 * The fixtures are a byte copy of designIQ's, chosen by what the copied tests declare: the engine's
 * inputs, the reading's input and its goldens. A file no list names is one nobody reads.
 * fixtures/engine-out/ is left out: engine.test.ts holds its file names itself.
 */
import { readdirSync } from "node:fs";
import { join, posix, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

import { INPUTS as ENGINE_INPUTS } from "./engine-context-map-inputs.js";
import { GOLDENS, INPUTS as READING_INPUTS } from "./reading-context-map-inputs.js";

const TEST = fileURLToPath(new URL(".", import.meta.url));

it("holds the fixtures the copied tests declare and no other", () => {
  const found = readdirSync(join(TEST, "fixtures"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(TEST, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .filter((path) => !path.startsWith("fixtures/engine-out/"));
  const declared = [
    ...ENGINE_INPUTS.map((name) => `fixtures/engine-in/context-map/${name}`),
    ...READING_INPUTS.map((path) => posix.normalize(path)),
    ...GOLDENS.map((name) => `fixtures/reading-out/context-map/${name}`),
  ];
  expect(found.sort()).toEqual(declared.sort());
});
