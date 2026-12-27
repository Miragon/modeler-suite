import { defineConfig, devices } from "@playwright/test";

/**
 * The Orca specs, as a regular expression: a glob matches the absolute path, which may hold an
 * "orca" folder of its own.
 */
const ORCA_SPECS = /[\\/]tests[\\/]orca[\\/].*\.spec\.ts$/;

/**
 * The Playwright config of a modeler's e2e suite (`e2e/playwright.config.ts`), its specs in
 * `tests/`. Four projects:
 *  - `webapp`: the web app in Chromium, every spec outside `tests/vscode/` and `tests/orca/`, on the
 *    web app's dev server (`npm run <webappScript> -w apps/webapp`, from the modeler's folder).
 *  - `vscode-webview`: `tests/vscode/`, the webview inside the shell's VS Code stub on the e2e
 *    suite's own Vite server (`npm run dev:webview`, `webview-test.html`). VS Code's webviews are
 *    Chromium.
 *  - `orca-editor`: `tests/orca/`, the Orca editor inside the shell's Orca stub on the same server
 *    (`orca-test.html`); Orca's frames are Chromium too. Only with `orca`.
 *  - `webapp-webkit`: the `webkitSpecs` of the web app in Safari's engine, on the web app's server.
 *    The shell's conformance kit stays in Chromium: its tab-order checks need a Tab that reaches
 *    buttons, which WebKit's does not by default.
 * `E2E_PORT` and `E2E_WEBVIEW_PORT` replace the two ports, so suites run side by side; `projects`
 * adjusts the four for a suite that runs its specs another way.
 */
export function modelerPlaywrightConfig({
  ports,
  webappScript = "dev:app",
  webkitSpecs = [],
  orca = true,
  snapshotPathTemplate = "{testDir}/{testFileName}-snapshots/{arg}{ext}",
  projects = (defaults) => defaults,
}) {
  const webappPort = process.env.E2E_PORT ?? String(ports.webapp);
  const webviewPort = process.env.E2E_WEBVIEW_PORT ?? String(ports.webview);
  const urls = {
    webapp: `http://localhost:${webappPort}`,
    // The webview server listens on 127.0.0.1 (e2e/webview/vite.config.ts).
    webview: `http://127.0.0.1:${webviewPort}`,
  };
  const defaults = [
    {
      name: "webapp",
      testIgnore: ["**/vscode/**", ORCA_SPECS],
      use: { ...devices["Desktop Chrome"], baseURL: urls.webapp },
    },
    {
      name: "vscode-webview",
      testMatch: "**/vscode/**/*.spec.ts",
      use: { ...devices["Desktop Chrome"], baseURL: urls.webview },
    },
    ...(orca
      ? [
          {
            name: "orca-editor",
            testMatch: ORCA_SPECS,
            use: { ...devices["Desktop Chrome"], baseURL: urls.webview },
          },
        ]
      : []),
    ...(webkitSpecs.length > 0
      ? [
          {
            name: "webapp-webkit",
            testMatch: webkitSpecs.map((spec) => `**/${spec}`),
            use: { ...devices["Desktop Safari"], baseURL: urls.webapp },
          },
        ]
      : []),
  ];
  return defineConfig({
    testDir: "./tests",
    snapshotPathTemplate,
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    ...(process.env.CI ? { workers: 1 } : {}),
    reporter: process.env.CI ? [["html", { open: "never" }], ["list"]] : "list",
    use: { trace: "on-first-retry" },
    projects: projects(defaults, urls),
    webServer: [
      {
        command: `npm run ${webappScript} -w apps/webapp -- --port ${webappPort} --strictPort`,
        cwd: "..",
        url: urls.webapp,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
      {
        command: "npm run dev:webview",
        url: `${urls.webview}/webview-test.html`,
        env: { E2E_WEBVIEW_PORT: webviewPort },
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
    ],
  });
}
