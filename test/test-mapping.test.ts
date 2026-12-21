import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { ARCHITECTURE_ROOTS } from "./support/architecture-roots";
import { scanTestMapping } from "./support/test-mapping";

/** T1 of docs/architecture/rules.md: every test has its file in `src`, one per environment. */

const probeRoot = mkdtempSync(join(tmpdir(), "t1-probe-"));

function probeTree(name: string, files: readonly string[]) {
  const root = join(probeRoot, name);
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), file.endsWith(".json") ? "{}" : "export {};\n");
  }
  return root;
}

function findings(root: string) {
  return scanTestMapping(root).map((finding) => finding.id);
}

afterAll(() => rmSync(probeRoot, { recursive: true, force: true }));

describe("the test mapping (T1)", () => {
  it("lets a unit and a browser test of a file through, in any folder", () => {
    const root = probeTree("mapped", [
      "packages/renderer/package.json",
      "packages/renderer/src/draw/shape.ts",
      "packages/renderer/src/Board.tsx",
      "packages/renderer/test/shape.test.ts",
      "packages/renderer/test/browser/shape.browser.test.ts",
      "packages/renderer/src/Board.test.tsx",
    ]);
    expect(findings(root)).toEqual([]);
  });

  it("lets a test of a workspace's script through, but not of its config", () => {
    const root = probeTree("script", [
      "apps/editors/package.json",
      "apps/editors/src/registry.ts",
      "apps/editors/build/esbuild.mjs",
      "apps/editors/vite.config.mjs",
      "apps/editors/test/esbuild.test.ts",
      "apps/editors/test/vite.config.test.ts",
    ]);
    expect(findings(root)).toEqual(["T1 apps/editors/test/vite.config.test.ts"]);
  });

  it("rejects a test without its file in src", () => {
    const root = probeTree("unmapped", [
      "packages/dsl/package.json",
      "packages/dsl/src/parser.ts",
      "packages/dsl/test/parser.round-trip.test.ts",
      "packages/dsl/test/lexer.test.ts",
    ]);
    expect(findings(root)).toEqual([
      "T1 packages/dsl/test/lexer.test.ts",
      "T1 packages/dsl/test/parser.round-trip.test.ts",
    ]);
  });

  it("rejects a file in another workspace's src", () => {
    const root = probeTree("other-workspace", [
      "packages/dsl/package.json",
      "packages/dsl/src/parser.ts",
      "apps/webapp/package.json",
      "apps/webapp/src/main.ts",
      "apps/webapp/test/parser.test.ts",
    ]);
    expect(findings(root)).toEqual(["T1 apps/webapp/test/parser.test.ts"]);
  });

  it("rejects a second unit or browser test of one file", () => {
    const root = probeTree("twice", [
      "packages/renderer/package.json",
      "packages/renderer/src/shape.ts",
      "packages/renderer/test/a/shape.test.ts",
      "packages/renderer/test/b/shape.test.ts",
      "packages/renderer/test/a/shape.browser.test.ts",
      "packages/renderer/test/b/shape.browser.test.ts",
    ]);
    expect(findings(root)).toEqual([
      "T1 packages/renderer/test/b/shape.browser.test.ts",
      "T1 packages/renderer/test/b/shape.test.ts",
    ]);
  });

  it("leaves drift tests, kit bindings, e2e specs and smokes alone", () => {
    const root = probeTree("exempt", [
      "package.json",
      "src/index.ts",
      "test/theme.sync.test.ts",
      "test/notation.conformance.test.ts",
      "test/conformance.browser.test.ts",
      "e2e/chrome.test.ts",
      "test-smoke/smoke.test.ts",
    ]);
    expect(findings(root)).toEqual([]);
  });
});

describe.each(ARCHITECTURE_ROOTS)("the tests of $name", ({ path }) => {
  it("each have their file in src, one per environment (T1)", () => {
    expect(scanTestMapping(path).map((finding) => `${finding.id}: ${finding.detail}`)).toEqual([]);
  });
});
