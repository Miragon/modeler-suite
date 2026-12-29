/**
 * The fixtures are a byte copy of designIQ's, chosen by what the copied tests declare: the engine's
 * inputs, the reading's inputs and its goldens. A file no list names is one nobody reads.
 * The goldens of the engine are left out: engine.test.ts holds the file names of
 * fixtures/engine-out/team-topology/ itself, and apply.test.ts those of
 * fixtures/engine-held/team-topology/.
 */
import { readdirSync } from "node:fs";
import { join, posix, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

import { INPUTS as ENGINE_INPUTS } from "./engine-team-topology-inputs.js";
import { GOLDENS, INPUTS as READING_INPUTS } from "./reading-team-topology-inputs.js";

const ENGINE_GOLDEN = /^fixtures\/engine-(out|held)\/team-topology\/[^/]+$/;
const TEST = fileURLToPath(new URL(".", import.meta.url));

it("holds the fixtures the copied tests declare and no other", () => {
  const found = readdirSync(join(TEST, "fixtures"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(TEST, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .filter((path) => !ENGINE_GOLDEN.test(path));
  const declared = [
    ...ENGINE_INPUTS.map((name) => `fixtures/engine-in/team-topology/${name}`),
    ...READING_INPUTS.map((path) => posix.normalize(path)),
    ...GOLDENS.map((name) => `fixtures/reading-out/team-topology/${name}`),
  ];
  expect(found.sort()).toEqual(declared.sort());
});
