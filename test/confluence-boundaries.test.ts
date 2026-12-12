import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Guards the dependency-cruiser rules of the Confluence app: each rule gets a probe file with an
 * import it forbids, cruised with the real config, so a rule that stops matching (a renamed folder,
 * a resolved path of another shape) fails here instead of letting everything through.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DEPCRUISE = join(ROOT, "node_modules/.bin/depcruise");
const require = createRequire(import.meta.url);

interface Probe {
  /** The probe's path from the config's folder; it must not exist yet. */
  file: string;
  code: string;
  /**
   * The rule the probe breaks. Without one, the probe breaks nothing itself (a cycle is reported
   * once, from its first file).
   */
  rule?: string;
}

interface Violation {
  from: string;
  to: string;
  rule: { name: string };
}

/** Writes the probes, cruises them with the folder's config and removes them again. */
function violationsOf(folder: string, probes: readonly Probe[]): Violation[] {
  const root = join(ROOT, folder);
  try {
    for (const probe of probes) {
      mkdirSync(dirname(join(root, probe.file)), { recursive: true });
      writeFileSync(join(root, probe.file), probe.code, { flag: "wx" });
    }
    const cruise = spawnSync(
      DEPCRUISE,
      [
        ...probes.map((probe) => probe.file),
        "--config",
        ".dependency-cruiser.cjs",
        "--output-type",
        "json",
      ],
      { cwd: root, encoding: "utf8" },
    );
    if (!cruise.stdout) throw new Error(`depcruise in ${folder} failed: ${cruise.stderr}`);
    const result = JSON.parse(cruise.stdout) as { summary: { violations: Violation[] } };
    return result.summary.violations;
  } finally {
    for (const probe of probes) rmSync(join(root, probe.file), { force: true });
  }
}

/** Every probe with a rule breaks it; a probe without one breaks nothing. */
function expectProbes(folder: string, probes: readonly Probe[]) {
  const violations = violationsOf(folder, probes);
  for (const probe of probes) {
    const found = violations.filter((violation) => violation.from === probe.file);
    if (probe.rule) {
      expect(
        found.map((violation) => violation.rule.name),
        probe.file,
      ).toContain(probe.rule);
    } else {
      expect(found, probe.file).toEqual([]);
    }
  }
}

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
