import { defineConfig } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";

// Two projects so the default `npm test` stays fast and node-only, while egon-core and the
// renderer's wrapper run in real Chromium via `npm run test:browser`: jsdom has no
// SVGElement.getBBox() or text measuring, which diagram-js relies on.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.ts"],
          exclude: ["packages/renderer/test/browser/**", "**/node_modules/**"],
          // The VS Code host imports the ambient `vscode` runtime, which only exists inside the
          // editor. Point it at a thin in-repo mock so host and protocol logic is unit-testable.
          alias: {
            vscode: new URL("./apps/vscode/test/__mocks__/vscode.ts", import.meta.url).pathname,
          },
        },
      },
      {
        // Pre-bundled up front: discovered during the run, Vite would reload the page mid-suite.
        optimizeDeps: {
          include: [
            "@miragon/modeler-api",
            "@miragon/modeler-api/conformance",
            "egon-core",
            "egon-core/collaborative",
            "egon-core/document",
            "jsonc-parser",
            "diagram-js",
            "diagram-js/lib/features/context-pad",
            "diagram-js/lib/features/hand-tool",
            "diagram-js/lib/features/keyboard-move-selection",
            "diagram-js/lib/features/keyboard-move-selection/KeyboardMoveSelection",
          ],
        },
        test: {
          name: "browser",
          include: ["packages/renderer/test/browser/**/*.test.ts"],
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
});
