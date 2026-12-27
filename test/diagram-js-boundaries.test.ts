import { describe, it } from "vitest";
import {
  expectEveryRuleProbed,
  expectProbes,
  type Probe,
} from "./support/dependency-cruiser-probes";

const KIT = "packages/diagram-js";

const probes: readonly Probe[] = [
  {
    file: "src/support/probe-inner.ts",
    code: 'import "../keys/index.js";',
    rule: "layers-inner",
  },
  {
    file: "src/edit-lock/probe-middle.ts",
    code: 'import "../palette/index.js";',
    rule: "layers-middle",
  },
  {
    file: "src/palette/probe-deep.ts",
    code: 'import "../keys/key-scope.js";',
    rule: "folder-public-api",
  },
  {
    file: "src/palette/probe-shell.ts",
    code: 'import "@miragon/modeler-shell";',
    rule: "no-shell",
  },
  {
    file: "src/palette/probe-modeler.ts",
    code: 'import "@miragon/event-storming-renderer";',
    rule: "no-modeler",
  },
  {
    file: "src/palette/probe-contract.ts",
    code: 'import { MODELER_API_VERSION } from "@miragon/modeler-api"; export { MODELER_API_VERSION };',
    rule: "contract-types-only",
  },
  {
    file: "src/palette/probe-peer.ts",
    code: 'import "tiny-svg";',
    rule: "peers-only",
  },
  {
    file: "src/palette/probe-test.ts",
    code: 'import "../../test/diagram.ts";',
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
  {
    file: "src/palette/probe-allowed.ts",
    code: 'import "../keys/index.js"; import "diagram-js/lib/core/EventBus"; import type { FreeArea } from "@miragon/modeler-api"; export type { FreeArea };',
  },
];

describe("@miragon/modeler-diagram-js's layers", () => {
  it("rejects each import its rules forbid and lets the palette build on the keys", () => {
    expectProbes(KIT, probes);
  });

  it("probes every rule of its config", () => {
    expectEveryRuleProbed(KIT, probes);
  });
});
