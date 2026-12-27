import { describe, it } from "vitest";
import {
  expectEveryRuleProbed,
  expectProbes,
  type Probe,
} from "./support/dependency-cruiser-probes";

const SHELL = "packages/shell";

const probes: readonly Probe[] = [
  {
    file: "src/core/probe-dom.ts",
    code: 'import "../dom/index.js";',
    rule: "core-is-innermost",
  },
  { file: "src/core/probe-node.ts", code: 'import "node:fs";', rule: "core-is-innermost" },
  {
    file: "src/core/probe-unresolved.ts",
    code: 'import "a-package-nobody-installed";',
    rule: "core-is-innermost",
  },
  {
    file: "src/dom/probe-diagram-js.ts",
    code: 'import "../diagram-js/index.js";',
    rule: "dom-on-core",
  },
  {
    file: "src/diagram-js/probe-ide.ts",
    code: 'import "../ide/index.js";',
    rule: "diagram-js-on-dom",
  },
  { file: "src/export/probe-dom.ts", code: 'import "../dom/index.js";', rule: "export-on-core" },
  {
    file: "src/ide/probe-vscode.ts",
    code: 'import "../vscode/webview/index.js";',
    rule: "ide-below-hosts",
  },
  {
    file: "src/web/probe-ide.ts",
    code: 'import "../ide/index.js";',
    rule: "web-on-diagram-js-and-export",
  },
  {
    file: "src/web/probe-vscode.ts",
    code: 'import "../vscode/webview/index.js";',
    rule: "web-on-diagram-js-and-export",
  },
  {
    file: "src/export/probe-web.ts",
    code: 'import "../web/index.js";',
    rule: "export-on-core",
  },
  {
    file: "src/vscode/extension/probe-dom.ts",
    code: 'import "../../dom/index.js";',
    rule: "vscode-extension-without-page",
  },
  {
    file: "src/vscode/probe-protocol-webview.ts",
    code: 'import "./webview/index.js";',
    rule: "vscode-extension-without-page",
  },
  {
    file: "src/vscode/webview/probe-extension.ts",
    code: 'import "../extension/index.js";',
    rule: "vscode-webview-is-a-page",
  },
  {
    file: "src/orca/webview/probe-extension.ts",
    code: 'import "../../vscode/extension/index.js";',
    rule: "orca-on-vscode-webview",
  },
  {
    file: "src/dom/probe-testing.ts",
    code: 'import "../testing/index.js";',
    rule: "testing-last",
  },
  {
    file: "src/probe-entry-testing.ts",
    code: 'import "./testing/vscode-stub.js";',
    rule: "testing-last",
  },
  {
    file: "src/testing/probe-driver.ts",
    code: 'import "./vscode-electron/index.js";',
    rule: "drivers-only-in-their-entries",
  },
  {
    file: "src/probe-entry-driver.ts",
    code: 'import "./testing/orca-electron/index.js";',
    rule: "drivers-only-in-their-entries",
  },
  {
    file: "src/ide/probe-internal.ts",
    code: 'import "../dom/menu.js";',
    rule: "folder-public-api",
  },
  {
    file: "src/core/probe-cycle-a.ts",
    code: 'import "./probe-cycle-b.js";',
    rule: "no-circular",
  },
  { file: "src/core/probe-cycle-b.ts", code: 'import "./probe-cycle-a.js";' },
  {
    file: "src/probe-folder-a/index.ts",
    code: 'import "../probe-folder-b/index.js";',
    rule: "no-folder-cycle",
    from: "src/probe-folder-a",
  },
  { file: "src/probe-folder-b/index.ts", code: "export {};" },
  {
    file: "src/probe-folder-b/back.ts",
    code: 'import "../probe-folder-a/index.js";',
    // The shell names the folders whose index another folder may use; a new one is none of them.
    rule: "folder-public-api",
  },
  {
    file: "src/orca/webview/probe-allowed.ts",
    code: 'import "../../vscode/webview/index.js";\nimport "../../ide/index.js";\nimport "../../dom/index.js";',
  },
  {
    file: "src/testing/probe-allowed.ts",
    code: 'import "../vscode/extension/index.js";\nimport "../orca/webview/index.js";',
  },
  { file: "src/testing-probe-allowed.ts", code: 'import "./testing/vscode-stub.js";' },
  {
    file: "src/web/probe-allowed.ts",
    code: 'import "../diagram-js/index.js";\nimport "../export/index.js";\nimport "../dom/index.js";\nimport "../core/index.js";',
  },
];

describe("@miragon/modeler-shell's layers", () => {
  it("rejects each import its rules forbid, and lets the public index of each layer below through", () => {
    expectProbes(SHELL, probes);
  });

  it("probes every rule of its config", () => {
    expectEveryRuleProbed(SHELL, probes);
  });
});
