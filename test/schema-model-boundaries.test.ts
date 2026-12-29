import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "vitest";
import { expectProbes, type Probe } from "./support/dependency-cruiser-probes";

/** Guards the light entries of the modelers' schema models: what loads one gets no zod with it. */

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/**
 * An entry cannot be a probe beside the real one, so the probes make a tree of their own, cruised
 * with the modeler's real config.
 */
function expectEntryProbes(modeler: string, probes: readonly Probe[]) {
  const tree = mkdtempSync(join(tmpdir(), "schema-model-entries-"));
  try {
    writeFileSync(join(tree, "tsconfig.json"), JSON.stringify({ include: ["packages"] }));
    expectProbes(tree, probes, join(ROOT, "modelers", modeler, ".dependency-cruiser.cjs"));
  } finally {
    rmSync(tree, { recursive: true, force: true });
  }
}

describe("the ./interactions entry of @miragon/team-topologies-schema-model", () => {
  const RULE = "interactions-entry-on-the-types-alone";
  const IMPORTS = ["zod", "nanoid", "jsonc-parser", "node:fs", "./schema.js"];
  const source = (name: string, code: string, rule?: string): Probe => ({
    file: `packages/schema-model/src/${name}.ts`,
    code,
    ...(rule ? { rule } : {}),
  });
  const schema = source("schema", "export type Parsed = string;");

  it.each(IMPORTS)("does not import %s, nor does the types.ts it loads", (target) => {
    const code = `import "${target}";`;
    expectEntryProbes("team-topologies", [
      schema,
      source("interactions", code, RULE),
      source("types", code, RULE),
    ]);
  });

  it("may import types.ts, and any type", () => {
    expectEntryProbes("team-topologies", [
      schema,
      source("types", "export const MODES = [];"),
      source(
        "interactions",
        'import type { Parsed } from "./schema.js";\nexport { MODES } from "./types.js";\nexport type Text = Parsed;',
      ),
    ]);
  });
});
