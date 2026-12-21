import { describe, it } from "vitest";
import {
  expectEveryRuleProbed,
  expectProbes,
  type Probe,
} from "./support/dependency-cruiser-probes";

const API = "packages/api";

const probes: readonly Probe[] = [
  {
    file: "src/probe-kit.ts",
    code: 'import "./conformance/harness.js";',
    rule: "contract-without-kit",
  },
  { file: "src/probe-node.ts", code: 'import "node:fs";', rule: "no-dependencies" },
  {
    file: "src/probe-package.ts",
    code: 'import "a-package-nobody-installed";',
    rule: "no-dependencies",
  },
  {
    file: "src/probe-folder/deep.ts",
    code: 'import "../conformance/harness.js";',
    rule: "folder-public-api",
  },
  {
    file: "src/conformance/probe-test.ts",
    code: 'import "../../test/support.ts";',
    rule: "test-code-only-in-tests",
  },
  { file: "src/probe-cycle-a.ts", code: 'import "./probe-cycle-b.js";', rule: "no-circular" },
  { file: "src/probe-cycle-b.ts", code: 'import "./probe-cycle-a.js";' },
  {
    file: "src/probe-folder-a/index.ts",
    code: 'import "../probe-folder-b/index.js";',
    rule: "no-folder-cycle",
    from: "src/probe-folder-a",
  },
  { file: "src/probe-folder-b/index.ts", code: "export {};" },
  { file: "src/probe-folder-b/back.ts", code: 'import "../probe-folder-a/index.js";' },
  { file: "src/conformance/probe-allowed.ts", code: 'import "../index.js";' },
];

describe("@miragon/modeler-api's layers", () => {
  it("rejects each import its rules forbid and lets the kit build on the contract", () => {
    expectProbes(API, probes);
  });

  it("probes every rule of its config", () => {
    expectEveryRuleProbed(API, probes);
  });
});
