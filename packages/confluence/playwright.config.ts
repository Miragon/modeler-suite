import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { defineConfig } from "@playwright/test";
import { notationApps } from "../../extensions/confluence/notation-apps.mjs";

/**
 * One shared spec for every notation of the Forge app (`notation-apps.mjs`): each gets a project
 * and a harness server of its own, on its built editor and a fresh data folder.
 */
const require = createRequire(import.meta.url);
const FIRST_PORT = Number(process.env["CONFLUENCE_E2E_PORT"] ?? 5310);

const notations = notationApps.map((app, index) => ({
  app,
  directory: dirname(require.resolve(`${app}/package.json`)),
  port: FIRST_PORT + index,
}));

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: process.env["CI"] ? [["list"], ["github"]] : "list",
  use: { viewport: { width: 1400, height: 900 } },
  projects: notations.map(({ app, port }) => ({
    name: app,
    use: { browserName: "chromium", baseURL: `http://localhost:${port}` },
  })),
  webServer: notations.map(({ directory, port }) => ({
    command: `node ${join(directory, "build.mjs")} && node src/testing/harness-server.mjs`,
    url: `http://localhost:${port}/`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      PORT: String(port),
      HARNESS_EDITOR_DIR: join(directory, "harness-build"),
      HARNESS_DATA_DIR: mkdtempSync(join(tmpdir(), "modeler-confluence-e2e-")),
    },
  })),
});
