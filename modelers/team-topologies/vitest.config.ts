import { defineConfig } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";
import { fileURLToPath, URL } from "node:url";

// The packages are consumed from SOURCE (mirrors the tsconfig paths / app aliases) so no project
// needs a prior build. Separate projects so the default `npm test` stays fast and DOM-light (`unit`,
// and `operations`, the operations package in plain Node), while
// the renderer browser-integration layer runs opt-in in real Chromium via `npm run test:browser`
// (jsdom can't provide SVGElement.getBBox() / getComputedTextLength(), which the renderer relies on)
// and the extension's smoke test opt-in in a real VS Code via `npm run test:vscode` (it needs a
// display, packs the VSIX and downloads VS Code once).
const alias = {
  "@miragon/team-topologies-renderer/theme/cd-tokens.generated.json": fileURLToPath(
    new URL("./packages/renderer/src/theme/cd-tokens.generated.json", import.meta.url),
  ),
  "@miragon/team-topologies-renderer": fileURLToPath(
    new URL("./packages/renderer/src/index.ts", import.meta.url),
  ),
  "@miragon/team-topologies-schema-model/interactions": fileURLToPath(
    new URL("./packages/schema-model/src/interactions.ts", import.meta.url),
  ),
  "@miragon/team-topologies-schema-model/notation": fileURLToPath(
    new URL("./packages/schema-model/src/notation/index.ts", import.meta.url),
  ),
  "@miragon/team-topologies-schema-model": fileURLToPath(
    new URL("./packages/schema-model/src/index.ts", import.meta.url),
  ),
};

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          globals: true,
          environment: "jsdom",
          include: [
            "packages/*/src/**/*.{test,spec}.{ts,tsx}",
            "packages/schema-model/test/**/*.test.ts",
            "apps/*/src/**/*.{test,spec}.{ts,tsx}",
            "apps/*/test/**/*.{test,spec}.ts",
          ],
          exclude: ["packages/renderer/test/browser/**", "**/node_modules/**", "**/dist/**"],
        },
      },
      "packages/operations/vitest.config.ts",
      {
        resolve: { alias },
        test: {
          name: "browser",
          include: ["packages/renderer/test/browser/**/*.{test,spec}.ts"],
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [{ browser: "chromium" }],
          },
        },
      },
      {
        resolve: { alias },
        test: {
          name: "vscode",
          environment: "node",
          include: ["apps/vscode/test-smoke/**/*.test.ts"],
          // Smoke files run one at a time: two at once would unpack the same VS Code into one folder.
          fileParallelism: false,
        },
      },
      {
        // The Orca plugin in a real Orca (`npm run test:orca`, on Linux under xvfb-run, or
        // `test:orca:docker`): it needs a display and the extracted Orca in ORCA_APP.
        test: {
          name: "orca",
          environment: "node",
          include: ["apps/orca/test-smoke/**/*.test.ts"],
          fileParallelism: false,
        },
      },
    ],
  },
});
