import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../scripts/third-party-notices.mjs", import.meta.url));

// The page bundles egon-core, its runtime dependencies and every npm package Vite pulls in, and its
// build ships THIRD_PARTY_NOTICES.md beside it: a dependency added or bumped without regenerating
// fails here.
describe("THIRD_PARTY_NOTICES.md of the web app", () => {
  it("lists the license of everything the page bundles", async () => {
    await expect(promisify(execFile)(process.execPath, [script, "--check"])).resolves.toBeDefined();
  }, 30_000);

  it("lists egon-core's runtime dependencies, its bundled code and the copied icons", async () => {
    const notices = await readFile(new URL("../THIRD_PARTY_NOTICES.md", import.meta.url), "utf8");
    expect(notices).toMatch(/^## egon-core \d+\.\d+\.\d+ \(GPL-3\.0-or-later\)$/m);
    for (const dependency of [
      "diagram-js",
      "diagram-js-direct-editing",
      "didi",
      "dompurify",
      "preact",
    ]) {
      expect(notices).toMatch(new RegExp(`^## ${dependency} \\d+\\.\\d+\\.\\d+ `, "m"));
    }
    expect(notices).toContain("## Bundled in egon-core");
    expect(notices).toMatch(/^## Material Icons \(.* 0\.14\.15, Apache-2\.0\)$/m);
  });
});
