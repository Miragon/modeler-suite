import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync } from "oxc-parser";

/**
 * Drift guard: guide §2 (brand-lint A2) allows no dash as a connector in what the modeler says to
 * its users: diagnostics, toasts, tooltips, labels, the npm descriptions and the VS Code manifest.
 * brand-lint reads only the colours of a TypeScript file and no JSON, so this test reads their
 * strings, with A2's own pattern: an em dash, or an en dash after a space and before a space, a
 * punctuation mark or the end. Ranges such as `2–4` pass.
 */
const modelerRoot = fileURLToPath(new URL("../../../", import.meta.url));

const CONNECTOR_DASH = /—| –(?=[\s,;.:!?)]|$)/;

const SOURCE_DIRECTORIES = [
  "packages/schema-model/src",
  "packages/dsl/src",
  "packages/renderer/src",
  "apps/webapp/src",
  "apps/vscode/src",
];

const MANIFESTS = SOURCE_DIRECTORIES.map((directory) => join(dirname(directory), "package.json"));

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter(
      (entry) => entry.isFile() && entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts"),
    )
    .map((entry) => join(entry.parentPath, entry.name));
}

interface Node {
  readonly type: string;
  readonly start: number;
  readonly [field: string]: unknown;
}

/** Every string, template and regular-expression literal of a file, with its line; no comments. */
function literals(file: string): { line: number; text: string }[] {
  const text = readFileSync(file, "utf8");
  const lineOf = (offset: number) => text.slice(0, offset).split("\n").length;
  const found: { line: number; text: string }[] = [];
  const visit = (node: Node): void => {
    if (node.type === "Literal" && typeof node["value"] === "string") {
      found.push({ line: lineOf(node.start), text: node["value"] });
    } else if (node.type === "Literal" && node["regex"]) {
      found.push({ line: lineOf(node.start), text: String(node["raw"]) });
    } else if (node.type === "TemplateElement") {
      found.push({ line: lineOf(node.start), text: (node["value"] as { cooked: string }).cooked });
    }
    for (const value of Object.values(node)) {
      for (const child of Array.isArray(value) ? value : [value]) {
        if (child && typeof child === "object" && typeof child.type === "string") visit(child);
      }
    }
  };
  visit(parseSync(file, text).program as unknown as Node);
  return found;
}

/** Every string value of a JSON document, with its path of keys. */
function jsonStrings(value: unknown, path = ""): { path: string; text: string }[] {
  if (typeof value === "string") return [{ path, text: value }];
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) =>
    jsonStrings(child, path ? `${path}.${key}` : key),
  );
}

function manifestStrings(manifest: string): { path: string; text: string }[] {
  return jsonStrings(JSON.parse(readFileSync(join(modelerRoot, manifest), "utf8")));
}

describe("user-texts.sync: the modeler's texts join without a connector dash (guide §2)", () => {
  it("finds the literals to check", () => {
    const readingState = join(modelerRoot, "packages/dsl/src/reading-state.ts");
    expect(literals(readingState).some(({ text }) => text.includes("Line not understood"))).toBe(
      true,
    );
  });

  it("finds the manifest strings to check, down to the VS Code walkthrough", () => {
    expect(MANIFESTS).toContain(join("apps", "vscode", "package.json"));
    const paths = manifestStrings(join("apps", "vscode", "package.json")).map(({ path }) => path);
    expect(paths).toContain("description");
    expect(paths.some((path) => /^contributes\.commands\.\d+\.title$/.test(path))).toBe(true);
    expect(paths.some((path) => /^contributes\.walkthroughs\.\d+\.steps\./.test(path))).toBe(true);
  });

  it("flags an em dash and a spaced en dash, but not a range", () => {
    const texts = ["Not found — kept", "Not found – kept", "Not found –", "From 0.2–0.4"];
    expect(texts.map((text) => CONNECTOR_DASH.test(text))).toEqual([true, true, true, false]);
  });

  it("has no connector dash in a string, template or regular-expression literal of a package or app", () => {
    const withConnectorDash = SOURCE_DIRECTORIES.flatMap((directory) =>
      sourceFiles(join(modelerRoot, directory)).flatMap((file) =>
        literals(file)
          .filter(({ text }) => CONNECTOR_DASH.test(text))
          .map(({ line, text }) => `${relative(modelerRoot, file)}:${line} ${text}`),
      ),
    );
    expect(withConnectorDash).toEqual([]);
  });

  it("has no connector dash in a string of a package or app manifest", () => {
    const withConnectorDash = MANIFESTS.flatMap((manifest) =>
      manifestStrings(manifest)
        .filter(({ text }) => CONNECTOR_DASH.test(text))
        .map(({ path, text }) => `${manifest} ${path} ${text}`),
    );
    expect(withConnectorDash).toEqual([]);
  });
});
