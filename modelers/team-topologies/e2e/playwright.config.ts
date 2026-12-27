import { devices } from "@playwright/test";
import { modelerPlaywrightConfig } from "../../../tooling/playwright.mjs";

const FOCUS_HAND_BACK_SPEC = "focus-hand-back.spec.ts";

/**
 * The suite's projects come from the preset. Both hosts run the focus hand-back cases in WebKit
 * too (`webapp-webkit`, `vscode-webview-webkit`): Safari, and vscode.dev in Safari, do not focus a
 * button on a click, so there a control has to hand the focus to the canvas without ever having
 * held it. Playwright's WebKit on Linux, as in CI, probably focuses a clicked button like Chromium
 * does, unlike Safari on macOS; there the guard is the inspector's unit cases that click a button
 * without focusing it first. The snapshot path is platform-neutral, so one committed baseline is
 * valid on a macOS dev machine and on Linux CI.
 */
export default modelerPlaywrightConfig({
  ports: { webapp: 5180, webview: 5190 },
  webkitSpecs: [FOCUS_HAND_BACK_SPEC],
  snapshotPathTemplate: "{testDir}/__snapshots__/{testFileName}/{arg}{ext}",
  projects: (defaults, urls) => [
    ...defaults.map((project) =>
      project.name === "webapp-webkit" ? { ...project, testIgnore: "**/vscode/**" } : project,
    ),
    {
      name: "vscode-webview-webkit",
      testMatch: `**/vscode/${FOCUS_HAND_BACK_SPEC}`,
      use: { ...devices["Desktop Safari"], baseURL: urls.webview },
    },
  ],
});
