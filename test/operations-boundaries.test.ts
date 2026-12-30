import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  expectEveryRuleProbed,
  expectProbes,
  type Probe,
} from "./support/dependency-cruiser-probes";

/**
 * Guards the dependency-cruiser rules of @miragon/modeler-operations and of the operations package
 * a modeler builds on it: each rule gets a probe file with an import it forbids, cruised with the
 * real config of the package or the modeler.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const OPERATIONS = "packages/operations";

const probes: readonly Probe[] = [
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
    code: 'import "node:fs";\nimport "../kit/index.js";\nimport "../core/index.js";',
  },
  {
    file: "src/conformance/probe-deep.ts",
    code: 'import "../kit/report.js";',
    rule: "folder-public-api",
  },
  {
    file: "src/core/probe-outer.ts",
    code: 'import "../kit/index.js";',
    rule: "layers-core-innermost",
  },
  {
    file: "src/reading/probe-kit.ts",
    code: 'import "../kit/index.js";',
    rule: "layers-kit-and-reading-on-core",
  },
  {
    file: "src/kit/probe-test.ts",
    code: 'import "../../test/kit-inputs.js";',
    rule: "test-code-only-in-tests",
  },
  {
    file: "src/probe-folder-a/index.ts",
    code: 'import "../probe-folder-b/index.js";',
    rule: "no-folder-cycle",
    from: "src/probe-folder-a",
  },
  { file: "src/probe-folder-b/index.ts", code: "export {};" },
  { file: "src/probe-folder-b/back.ts", code: 'import "../probe-folder-a/index.js";' },
];

const GEOMETRY_PROBES: readonly Probe[] = [
  { file: "src/kit/report.ts", code: "export const cut = 1;" },
  {
    file: "src/kit/geometry.ts",
    code: 'import { cut } from "./report.js";\nexport const shown = cut;',
    rule: "geometry-imports-nothing",
  },
];

describe("@miragon/modeler-operations' boundaries", () => {
  it("rejects each import its rules forbid, and lets ./conformance use Node and the kit", () => {
    expectProbes(OPERATIONS, probes);
  });

  // geometry.test.ts runs src/kit/geometry.ts from its source in a child process, so the rule
  // binds that one file, which a probe cannot be beside the real one: the probe tree is a copy with
  // the package's tsconfig and a geometry.ts of its own, cruised with the package's real config.
  it("rejects any import in src/kit/geometry.ts, which the child-process test runs from source", () => {
    const tree = mkdtempSync(join(tmpdir(), "operations-geometry-"));
    try {
      copyFileSync(join(ROOT, OPERATIONS, "tsconfig.json"), join(tree, "tsconfig.json"));
      expectProbes(tree, GEOMETRY_PROBES, join(ROOT, OPERATIONS, ".dependency-cruiser.cjs"));
    } finally {
      rmSync(tree, { recursive: true, force: true });
    }
  });

  it("probes every rule of its config", () => {
    expectEveryRuleProbed(OPERATIONS, [...probes, ...GEOMETRY_PROBES]);
  });
});

/** What the preset (tooling/dependency-cruiser.cjs, operationsRules) holds every modeler's package to. */
const packageProbes: readonly Probe[] = [
  {
    file: "packages/operations/src/probe-designiq.ts",
    code: 'import "@designiq/notations";',
    rule: "operations-no-designiq",
  },
  {
    file: "packages/operations/test/probe-designiq.ts",
    code: 'import "@miragon/design-iq-validator";',
    rule: "operations-no-designiq",
  },
  {
    file: "packages/operations/src/probe-node.ts",
    code: 'import { readFileSync } from "node:fs";\nexport const read = readFileSync;',
    rule: "operations-runs-anywhere",
  },
  {
    file: "packages/operations/src/probe-node-type.ts",
    code: 'import type { Buffer } from "node:buffer";\nexport type Bytes = Buffer;',
  },
  {
    file: "packages/operations/src/probe-conformance.ts",
    code: 'import "@miragon/modeler-operations/conformance";',
    rule: "operations-src-without-conformance",
  },
  {
    file: "packages/operations/src/probe-kit.ts",
    code: 'import "@miragon/modeler-operations";',
  },
  {
    file: "packages/operations/test/probe-allowed.ts",
    code: 'import "node:fs";\nimport "@miragon/modeler-operations/conformance";',
  },
  {
    file: "packages/renderer/src/probe-kit.ts",
    code: 'import "@miragon/modeler-operations";',
    rule: "operations-for-hosts-only",
  },
];

/** The rules of a modeler's own config beside them, and its package's name where nobody may use it. */
const MODELER_PROBES: Readonly<Record<string, readonly Probe[]>> = {
  board: [
    {
      file: "packages/schema-model/src/probe-operations.ts",
      code: 'import "@miragon/board-operations";',
      rule: "operations-for-hosts-only",
    },
    {
      file: "packages/host/src/probe-operations.ts",
      code: 'import "@miragon/board-operations/reading";',
      rule: "operations-for-hosts-only",
    },
    {
      file: "apps/webapp/src/probe-operations.ts",
      code: 'import "@miragon/board-operations/findings";',
      rule: "operations-for-hosts-only",
    },
    {
      file: "packages/operations/src/engine/probe-files.ts",
      code: 'import "@miragon/board-files";',
      rule: "operations-on-the-schema-model",
    },
    {
      file: "packages/operations/src/engine/probe-renderer.ts",
      code: 'import "../../../renderer/src/index.js";',
      rule: "operations-on-the-schema-model",
    },
    {
      file: "packages/operations/src/engine/probe-schema-model.ts",
      code: 'import "@miragon/board-schema-model";\nimport "zod";',
    },
    {
      file: "packages/operations/src/reading/probe-zod.ts",
      code: 'import { z } from "zod";\nexport const text = z.string();',
      rule: "operations-reading-entries-without-the-engine",
    },
    // the engine through another file of src, which may take it
    {
      file: "packages/operations/src/reading/probe-indirect.ts",
      code: 'import "../probe-engine.js";',
      rule: "operations-reading-entries-without-the-engine",
    },
    { file: "packages/operations/src/probe-engine.ts", code: 'import "./engine/engine.js";' },
    {
      file: "packages/operations/src/reading/probe-schema-model.ts",
      code: 'import "@miragon/board-schema-model";',
    },
    {
      file: "packages/operations/src/reading/probe-engine.ts",
      code: 'import "../engine/engine.js";',
      rule: "layers-of-packages-operations",
    },
  ],
  "context-maps": [
    {
      file: "packages/schema-model/src/probe-operations.ts",
      code: 'import "@miragon/context-maps-operations";',
      rule: "operations-for-hosts-only",
    },
    {
      file: "apps/webapp/src/probe-operations.ts",
      code: 'import "@miragon/context-maps-operations/reading";',
      rule: "operations-for-hosts-only",
    },
    {
      file: "packages/operations/src/engine/probe-cml.ts",
      code: 'import "@miragon/context-maps-cml";',
      rule: "operations-on-the-schema-model",
    },
    {
      file: "packages/operations/src/engine/probe-schema-model.ts",
      code: 'import "@miragon/context-maps-schema-model";\nimport "zod";',
    },
    {
      file: "packages/operations/src/reading/probe-schema-model.ts",
      code: 'import "@miragon/context-maps-schema-model";',
      rule: "operations-reading-entry-on-the-kit-alone",
    },
    {
      file: "packages/operations/src/reading/probe-zod.ts",
      code: 'import { z } from "zod";\nexport const text = z.string();',
      rule: "operations-reading-entry-on-the-kit-alone",
    },
    {
      file: "packages/operations/src/reading/probe-findings.ts",
      code: 'import "./findings.js";',
      rule: "operations-reading-entry-on-the-kit-alone",
    },
    {
      file: "packages/operations/src/reading/probe-type.ts",
      code: 'import type { CmDocument } from "@miragon/context-maps-schema-model";\nexport type Map = CmDocument;',
    },
    {
      file: "packages/operations/src/reading/probe-engine.ts",
      code: 'import "../engine/engine.js";',
      rule: "layers-of-packages-operations",
    },
  ],
  "team-topologies": [
    {
      file: "packages/schema-model/src/probe-operations.ts",
      code: 'import "@miragon/team-topologies-operations";',
      rule: "operations-for-hosts-only",
    },
    {
      file: "packages/renderer/src/probe-operations.ts",
      code: 'import "@miragon/team-topologies-operations/findings";',
      rule: "operations-for-hosts-only",
    },
    {
      file: "apps/webapp/src/probe-operations.ts",
      code: 'import "@miragon/team-topologies-operations/reading";',
      rule: "operations-for-hosts-only",
    },
    {
      file: "packages/operations/src/engine/probe-renderer.ts",
      code: 'import "@miragon/team-topologies-renderer";',
      rule: "operations-on-the-schema-model",
    },
    {
      file: "packages/operations/src/engine/probe-renderer-source.ts",
      code: 'import "../../../renderer/src/index.js";',
      rule: "operations-on-the-schema-model",
    },
    // the devDependency is release-please's alone
    {
      file: "packages/operations/src/engine/probe-workspace.ts",
      code: 'import "@miragon/team-topologies-modeler-workspace";',
      rule: "operations-on-the-schema-model",
    },
    {
      file: "packages/operations/src/engine/probe-schema-model.ts",
      code: 'import "@miragon/team-topologies-schema-model";\nimport "zod";',
    },
    {
      file: "packages/operations/src/reading/probe-zod.ts",
      code: 'import { z } from "zod";\nexport const text = z.string();',
      rule: "operations-reading-entries-without-the-engine",
    },
    // the engine through another file of src, which may take it
    {
      file: "packages/operations/src/reading/probe-indirect.ts",
      code: 'import "../probe-engine.js";',
      rule: "operations-reading-entries-without-the-engine",
    },
    { file: "packages/operations/src/probe-engine.ts", code: 'import "./engine/engine.js";' },
    {
      file: "packages/operations/src/reading/probe-interactions.ts",
      code: 'import "@miragon/team-topologies-schema-model/interactions";',
    },
    {
      file: "packages/operations/src/reading/probe-nanoid.ts",
      code: 'import { nanoid } from "nanoid";\nexport const id = nanoid();',
      rule: "operations-reading-entry-on-the-kit-and-the-interactions",
    },
    {
      file: "packages/operations/src/reading/probe-schema-model.ts",
      code: 'import "@miragon/team-topologies-schema-model";',
      rule: "operations-reading-entry-on-the-kit-and-the-interactions",
    },
    {
      file: "packages/operations/src/reading/probe-notation.ts",
      code: 'import "@miragon/team-topologies-schema-model/notation";',
      rule: "operations-reading-entry-on-the-kit-and-the-interactions",
    },
    {
      file: "packages/operations/src/reading/probe-schema.ts",
      code: 'import "../../../schema-model/src/schema.js";',
      rule: "operations-reading-entry-on-the-kit-and-the-interactions",
    },
    {
      file: "packages/operations/src/reading/probe-findings.ts",
      code: 'import "./findings.js";',
      rule: "operations-reading-entry-on-the-kit-and-the-interactions",
    },
    {
      file: "packages/operations/src/reading/probe-type.ts",
      code: 'import type { TtDocument } from "@miragon/team-topologies-schema-model";\nexport type Diagram = TtDocument;',
    },
    {
      file: "packages/operations/src/reading/probe-engine.ts",
      code: 'import "../engine/engine.js";',
      rule: "layers-of-packages-operations",
    },
  ],
  "value-chain": [
    {
      file: "packages/schema-model/src/probe-operations.ts",
      code: 'import "@miragon/value-chain-operations";',
      rule: "operations-for-hosts-only",
    },
    {
      file: "packages/renderer/src/probe-operations.ts",
      code: 'import "@miragon/value-chain-operations/findings";',
      rule: "operations-for-hosts-only",
    },
    {
      file: "apps/webapp/src/probe-operations.ts",
      code: 'import "@miragon/value-chain-operations/reading";',
      rule: "operations-for-hosts-only",
    },
    {
      file: "packages/operations/src/engine/probe-renderer.ts",
      code: 'import "@miragon/value-chain-renderer";',
      rule: "operations-on-the-schema-model",
    },
    {
      file: "packages/operations/src/engine/probe-renderer-source.ts",
      code: 'import "../../../renderer/src/index.js";',
      rule: "operations-on-the-schema-model",
    },
    // a name npm finds nowhere without a build
    {
      file: "packages/operations/src/engine/probe-webapp.ts",
      code: 'import "@miragon/value-chain-webapp";',
      rule: "operations-on-the-schema-model",
    },
    {
      file: "packages/operations/src/engine/probe-schema-model.ts",
      code: 'import "@miragon/value-chain-schema-model";\nimport "zod";',
    },
    {
      file: "packages/operations/src/reading/probe-zod.ts",
      code: 'import { z } from "zod";\nexport const text = z.string();',
      rule: "operations-reading-entries-without-the-engine",
    },
    // the engine through another file of src, which may take it
    {
      file: "packages/operations/src/reading/probe-indirect.ts",
      code: 'import "../probe-engine.js";',
      rule: "operations-reading-entries-without-the-engine",
    },
    { file: "packages/operations/src/probe-engine.ts", code: 'import "./engine/engine.js";' },
    {
      file: "packages/operations/src/reading/probe-schema-model.ts",
      code: 'import "@miragon/value-chain-schema-model";',
      rule: "operations-reading-entry-on-the-kit-alone",
    },
    {
      file: "packages/operations/src/reading/probe-findings.ts",
      code: 'import "./findings.js";',
      rule: "operations-reading-entry-on-the-kit-alone",
    },
    {
      file: "packages/operations/src/reading/probe-type.ts",
      code: 'import type { ValueChainDocument } from "@miragon/value-chain-schema-model";\nexport type Chain = ValueChainDocument;',
    },
    {
      file: "packages/operations/src/reading/probe-engine.ts",
      code: 'import "../engine/engine.js";',
      rule: "layers-of-packages-operations",
    },
  ],
};

/**
 * The rule of each modeler that keeps the engine, and an import of zod, out of the entries beside
 * the root one.
 */
const ENTRY_RULES: Readonly<Record<string, string>> = {
  board: "operations-reading-entries-without-the-engine",
  "context-maps": "operations-reading-entry-on-the-kit-alone",
  "team-topologies": "operations-reading-entries-without-the-engine",
  "value-chain": "operations-reading-entries-without-the-engine",
};

interface LightReading {
  /** the rule that keeps the schema model out */
  readonly rule: string;
  /** the imports of the schema model it refuses */
  readonly refused: readonly string[];
  /** those it lets through */
  readonly allowed: readonly string[];
}

/** The modelers whose ./reading loads the kit and of the schema model nothing, or no more than `allowed`. */
const LIGHT_READINGS: Readonly<Record<string, LightReading>> = {
  "context-maps": {
    rule: "operations-reading-entry-on-the-kit-alone",
    refused: ["@miragon/context-maps-schema-model"],
    allowed: [],
  },
  "team-topologies": {
    rule: "operations-reading-entry-on-the-kit-and-the-interactions",
    refused: [
      "@miragon/team-topologies-schema-model",
      "@miragon/team-topologies-schema-model/notation",
    ],
    allowed: ["@miragon/team-topologies-schema-model/interactions"],
  },
  "value-chain": {
    rule: "operations-reading-entry-on-the-kit-alone",
    refused: ["@miragon/value-chain-schema-model"],
    allowed: [],
  },
};

/**
 * An entry cannot be a probe beside the real one, so its probe tree is a folder of its own, cruised
 * with the modeler's real config; `stubs` are the files of src the probes import.
 */
function expectEntryProbes(modeler: string, stubs: readonly string[], probes: readonly Probe[]) {
  const tree = mkdtempSync(join(tmpdir(), "operations-entries-"));
  try {
    writeFileSync(join(tree, "tsconfig.json"), JSON.stringify({ include: ["packages"] }));
    const files = stubs.map((name) => ({
      file: `packages/operations/src/${name}.ts`,
      code: "export {};",
    }));
    const config = join(ROOT, "modelers", modeler, ".dependency-cruiser.cjs");
    expectProbes(tree, [...files, ...probes], config);
  } finally {
    rmSync(tree, { recursive: true, force: true });
  }
}

const modelersWithOperations = readdirSync(join(ROOT, "modelers")).filter((modeler) =>
  existsSync(join(ROOT, "modelers", modeler, "packages/operations/package.json")),
);

describe.each(modelersWithOperations)("the operations package of %s", (modeler) => {
  const folder = `modelers/${modeler}`;
  const probes = [...packageProbes, ...(MODELER_PROBES[modeler] ?? [])];

  it("rejects each import its rules forbid, and lets its tests use Node and ./conformance", () => {
    expectProbes(folder, probes);
  });

  // Whoever loads an entry beside the root one (./reading, ./findings) does not get the engine, and
  // no such entry imports zod itself (Value Chain's ./findings gets it with the schema model).
  it.each(["./engine/engine.js", "./index.js", "zod"])(
    "lets no entry but the root one import %s",
    (target) => {
      const { exports } = require(join(ROOT, folder, "packages/operations/package.json")) as {
        exports: Record<string, unknown>;
      };
      const rule = ENTRY_RULES[modeler];
      expect(rule, "ENTRY_RULES names the modeler's rule").toBeDefined();
      const entries = Object.keys(exports).filter((key) => ![".", "./package.json"].includes(key));
      expect(entries).toContain("./reading");
      expectEntryProbes(
        modeler,
        ["index", "engine/engine"],
        entries.map((entry) => ({
          file: `packages/operations/src/${entry.slice(2)}.ts`,
          code: `import "${target}";`,
          rule,
        })),
      );
    },
  );

  const light = LIGHT_READINGS[modeler];
  it.each(light ? ["./reading/findings.js", ...light.refused] : [])(
    "lets the ./reading entry not import %s",
    (target) => {
      expectEntryProbes(
        modeler,
        ["reading/findings"],
        [
          {
            file: "packages/operations/src/reading.ts",
            code: `import "${target}";`,
            rule: light!.rule,
          },
        ],
      );
    },
  );

  it.each(light?.allowed ?? [])("lets the ./reading entry import %s", (target) => {
    expectEntryProbes(
      modeler,
      [],
      [{ file: "packages/operations/src/reading.ts", code: `import "${target}";` }],
    );
  });

  it("has a probe for every rule on it", () => {
    const { forbidden } = require(join(ROOT, folder, ".dependency-cruiser.cjs")) as {
      forbidden: { name: string }[];
    };
    const probed = new Set(probes.map((probe) => probe.rule));
    const onOperations = forbidden
      .map((rule) => rule.name)
      .filter((name) => name.startsWith("operations-") || name === "layers-of-packages-operations");
    expect(onOperations.filter((name) => !probed.has(name))).toEqual([]);
  });
});
