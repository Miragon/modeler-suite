import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "vitest";
import { expectProbes } from "./support/depcruise-probes";

/**
 * Guards the dependency-cruiser rules of @miragon/modeler-operations: each rule gets a probe file
 * with an import it forbids, cruised with the package's real config.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OPERATIONS = "packages/operations";

describe("@miragon/modeler-operations' boundaries", () => {
  it("rejects each import its rules forbid, and lets ./conformance use Node and the kit", () => {
    expectProbes(OPERATIONS, [
      {
        file: "src/kit/probe-notation.ts",
        code: 'import "@miragon/context-maps-schema-model";',
        rule: "no-notation",
      },
      {
        file: "test/probe-notation.ts",
        code: 'import "@miragon/team-topologies-schema-model";',
        rule: "no-notation",
      },
      {
        file: "src/core/probe-modelers.ts",
        code: 'import "../../../../modelers/board/packages/schema-model/src/index.js";',
        rule: "no-notation",
      },
      { file: "src/kit/probe-bpmn.ts", code: 'import "@miragon/bpmn-cli";', rule: "no-notation" },
      {
        file: "src/reading/probe-designiq.ts",
        code: 'import "@designiq/notations";',
        rule: "no-designiq",
      },
      {
        file: "src/conformance/probe-designiq.ts",
        code: 'import "@miragon/design-iq-validator";',
        rule: "no-designiq",
      },
      {
        file: "test/probe-designiq.ts",
        code: 'import "@designiq/model-engines";',
        rule: "no-designiq",
      },
      {
        file: "src/kit/probe-dom.ts",
        code: 'import "diagram-js/lib/layout/ManhattanLayout.js";',
        rule: "no-dom",
      },
      {
        file: "src/kit/probe-node.ts",
        code: 'import { readFileSync } from "node:fs";\nexport const read = readFileSync;',
        rule: "root-entry-runs-anywhere",
      },
      {
        file: "src/core/probe-conformance.ts",
        code: 'import "../conformance/kit-toy.js";',
        rule: "root-entry-without-conformance",
      },
      // src/index.ts is the root entry too; a probe beside it stands for the barrel, which the
      // probes cannot edit
      {
        file: "src/probe-barrel-node.ts",
        code: 'export { readFileSync } from "node:fs";',
        rule: "root-entry-runs-anywhere",
      },
      {
        file: "src/probe-barrel-conformance.ts",
        code: 'export * from "./conformance/kit-toy.js";',
        rule: "root-entry-without-conformance",
      },
      {
        file: "src/probe-barrel-entry.ts",
        code: 'export * from "./conformance.js";',
        rule: "root-entry-without-conformance",
      },
      {
        file: "src/kit/probe-cycle-a.ts",
        code: 'import "./probe-cycle-b.js";',
        rule: "no-circular",
      },
      { file: "src/kit/probe-cycle-b.ts", code: 'import "./probe-cycle-a.js";' },
      {
        file: "src/reading/probe-node-type.ts",
        code: 'import type { Buffer } from "node:buffer";\nexport type Bytes = Buffer;',
      },
      {
        file: "src/conformance/probe-node-ok.ts",
        code: 'import "node:fs";\nimport "../kit/report.js";\nimport "../core/contract.js";',
      },
    ]);
  });

  // kit-geometry.test.ts runs src/kit/geometry.ts from its source in a child process, so the rule
  // binds that one file, which a probe cannot be beside the real one: the probe tree is a copy with
  // the package's tsconfig and a geometry.ts of its own, cruised with the package's real config.
  it("rejects any import in src/kit/geometry.ts, which the child-process test runs from source", () => {
    const tree = mkdtempSync(join(tmpdir(), "operations-geometry-"));
    try {
      copyFileSync(join(ROOT, OPERATIONS, "tsconfig.json"), join(tree, "tsconfig.json"));
      expectProbes(
        tree,
        [
          { file: "src/kit/report.ts", code: "export const cut = 1;" },
          {
            file: "src/kit/geometry.ts",
            code: 'import { cut } from "./report.js";\nexport const shown = cut;',
            rule: "geometry-imports-nothing",
          },
        ],
        join(ROOT, OPERATIONS, ".dependency-cruiser.cjs"),
      );
    } finally {
      rmSync(tree, { recursive: true, force: true });
    }
  });
});
