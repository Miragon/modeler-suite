import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../scripts/third-party-notices.mjs", import.meta.url));

// The VSIX bundles Lucide, the Geist fonts, egon-core and every npm package esbuild pulls in; their
// licenses must ship with it, so a dependency added or bumped without regenerating fails here.
describe("THIRD_PARTY_NOTICES.md", () => {
  it("lists the license of everything the bundles contain", async () => {
    await expect(promisify(execFile)(process.execPath, [script, "--check"])).resolves.toBeDefined();
  }, 30_000);

  it("credits the shell's Lucide icons, the Material Icons and egon-core's bundled code", async () => {
    const notices = await readFile(new URL("../THIRD_PARTY_NOTICES.md", import.meta.url), "utf8");
    const lucide = notices.slice(notices.indexOf("## Lucide"), notices.indexOf("ISC License"));
    expect(lucide).toContain("`@miragon/modeler-shell`");
    expect(notices).toMatch(/^## egon-core \d+\.\d+\.\d+ \(GPL-3\.0-or-later\)$/m);
    expect(notices).toContain("## Bundled in egon-core");
    expect(notices).toMatch(/^## Material Icons \(.* 0\.14\.15, Apache-2\.0\)$/m);
    expect(notices).toContain("react-colorful");
  });

  // Estonian sorts z between s and t, so a locale's order would put zod before tiny-svg.
  it("lists them in the same order whatever the language of the machine that builds it", async () => {
    await expect(
      promisify(execFile)(process.execPath, [script, "--check"], {
        env: { ...process.env, LC_ALL: "et_EE.UTF-8" },
      }),
    ).resolves.toBeDefined();
  }, 30_000);
});
