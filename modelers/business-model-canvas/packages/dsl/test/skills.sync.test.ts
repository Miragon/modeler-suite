import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { bmcBlocks, expectCanonicalExample } from "./support/bmc-examples.js";

const PLUGIN = fileURLToPath(
  new URL("../../../plugins/business-model-canvas-modeler/", import.meta.url),
);

function markdownFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return markdownFiles(path);
    return entry.name.endsWith(".md") ? [path] : [];
  });
}

const examples = markdownFiles(PLUGIN).flatMap((file) =>
  bmcBlocks(readFileSync(file, "utf8")).map((text, index) => ({
    name: `${relative(PLUGIN, file)} #${index + 1}`,
    text,
  })),
);

describe("the plugin's skills", () => {
  test("show .bmc examples", () => {
    expect(examples.length).toBeGreaterThanOrEqual(3);
  });

  test.each(examples)("$name parses without findings, validates and is canonical", ({ text }) => {
    expectCanonicalExample(text);
  });

  test("carry an exact version in plugin.json", () => {
    const manifest = JSON.parse(
      readFileSync(join(PLUGIN, ".claude-plugin/plugin.json"), "utf8"),
    ) as { name: string; version: string };
    expect(manifest.name).toBe("business-model-canvas-modeler");
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
