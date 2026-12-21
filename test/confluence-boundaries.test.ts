import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { expectProbes } from "./support/dependency-cruiser-probes";

/**
 * Guards the dependency-cruiser rules of the Confluence app: each rule gets a probe file with an
 * import it forbids, cruised with the real config (test/support/depcruise-probes.ts).
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);

describe("@miragon/modeler-confluence's layers", () => {
  it("rejects each import its rules forbid, and lets the index of core and confluence through", () => {
    expectProbes("packages/confluence", [
      {
        file: "src/core/probe-inner.ts",
        code: 'import "../browser/index.js";',
        rule: "core-is-innermost",
      },
      {
        file: "src/core/probe-shell.ts",
        code: 'import "@miragon/modeler-shell";',
        rule: "core-is-innermost",
      },
      {
        file: "src/core/probe-contract.ts",
        code: 'import { MODELER_API_VERSION } from "@miragon/modeler-api";\nexport const v = MODELER_API_VERSION;',
        rule: "core-contract-types-only",
      },
      {
        file: "src/confluence/probe-server.ts",
        code: 'import "../server/index.js";',
        rule: "confluence-on-core",
      },
      {
        file: "src/server/probe-browser.ts",
        code: 'import "../browser/index.js";',
        rule: "server-without-browser",
      },
      {
        file: "src/server/probe-shell.ts",
        code: 'import "@miragon/modeler-shell";',
        rule: "server-without-browser",
      },
      {
        file: "src/browser/probe-server.ts",
        code: 'import "../server/index.js";',
        rule: "browser-without-server",
      },
      {
        file: "src/browser/probe-testing.ts",
        code: 'import "../testing/index.js";',
        rule: "testing-last",
      },
      {
        file: "src/server/probe-internal.ts",
        code: 'import "../core/model-id.js";',
        rule: "folder-public-api",
      },
      {
        file: "src/core/probe-test.ts",
        code: 'import "../../test/support.ts";',
        rule: "test-code-only-in-tests",
      },
      { file: "src/browser/probe-forge.ts", code: 'import "@forge/bridge";', rule: "no-forge" },
      {
        file: "src/core/probe-notation.ts",
        code: 'import "@miragon/event-storming-dsl";',
        rule: "no-notation",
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
      { file: "src/probe-folder-b/back.ts", code: 'import "../probe-folder-a/index.js";' },
      {
        file: "src/server/probe-allowed.ts",
        code: 'import "../core/index.js";\nimport "../confluence/index.js";',
      },
    ]);
  });
});

describe("the Confluence rules of every modeler", () => {
  const modelers = readdirSync(join(ROOT, "modelers"));

  it.each(modelers)("%s's dependency-cruiser config carries them", (modeler) => {
    const config = require(join(ROOT, "modelers", modeler, ".dependency-cruiser.cjs")) as {
      forbidden: { name: string }[];
    };
    expect(config.forbidden.map((rule) => rule.name)).toEqual(
      expect.arrayContaining([
        "confluence-only-in-confluence-app",
        "confluence-through-exports",
        "confluence-notation-dom-free",
      ]),
    );
  });

  it("rejects each import they forbid, in Event Storming's notation app", () => {
    expectProbes("modelers/event-storming", [
      {
        file: "apps/webapp/src/probe-confluence.ts",
        code: 'import "@miragon/modeler-confluence/server";',
        rule: "confluence-only-in-confluence-app",
      },
      {
        file: "packages/renderer/src/probe-confluence.ts",
        code: 'import "@miragon/modeler-confluence";',
        rule: "confluence-only-in-confluence-app",
      },
      {
        file: "apps/confluence/src/probe-source.ts",
        code: 'import "../../../../../packages/confluence/src/core/index.js";',
        rule: "confluence-through-exports",
      },
      {
        file: "apps/confluence/src/probe-shell-reading.ts",
        code: 'import "@miragon/modeler-shell";',
        rule: "confluence-notation-dom-free",
      },
      {
        file: "apps/confluence/src/probe-editor-reading.ts",
        code: 'import "./editor.js";',
        rule: "confluence-notation-dom-free",
      },
      {
        file: "apps/confluence/src/probe-browser-reading.ts",
        code: 'import "@miragon/modeler-confluence";',
        rule: "confluence-notation-dom-free",
      },
      {
        file: "apps/confluence/src/probe-allowed-reading.ts",
        code: 'import "@miragon/modeler-confluence/server";',
      },
    ]);
  });
});

describe("the Forge app's two sides", () => {
  it("rejects each import its rules forbid", () => {
    expectProbes("extensions/confluence", [
      {
        file: "backend/probe-browser-entry.ts",
        code: 'import "@miragon/modeler-confluence";',
        rule: "functions-on-server-entry",
      },
      {
        file: "backend/probe-editor.ts",
        code: 'import "event-storming-confluence/editor";',
        rule: "functions-on-notations",
      },
      {
        file: "src/probe-forge-api.ts",
        code: 'import "@forge/api";',
        rule: "forge-server-only-in-functions",
      },
      {
        file: "backend/probe-bridge.ts",
        code: 'import "@forge/bridge";',
        rule: "forge-bridge-only-in-frames",
      },
      {
        file: "src/probe-server-entry.ts",
        code: 'import "@miragon/modeler-confluence/server";',
        rule: "frames-on-browser-entry",
      },
      {
        file: "src/probe-esbuild.ts",
        code: 'import "event-storming-confluence/esbuild";',
        rule: "frames-on-notation-entries",
      },
      {
        file: "backend/probe-frames.ts",
        code: 'import "../src/editor-place.js";',
        rule: "functions-and-frames-apart",
      },
      {
        file: "backend/probe-allowed.ts",
        code: 'import "@miragon/modeler-confluence/server";\nimport "event-storming-confluence/notation";',
      },
    ]);
  });
});
