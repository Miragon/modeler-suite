import { defineConfig, devices } from "@playwright/test";

const DEMO_PORT = 5181;

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://127.0.0.1:${DEMO_PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // On macOS, WebKit gives a clicked button no focus, as Firefox there does. The dialog's place
    // rests on the top layer, container units and `translate`, which each engine implements itself.
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
      testMatch: ["pointer-focus.spec.ts", "dialog-centre.spec.ts"],
    },
  ],
  webServer: {
    // CI runs Playwright twice in one container: the first run's killed server stays a zombie
    // that Vite's process lock takes for a live one. --strictPort guards the port instead.
    command: `vite --config demo/vite.config.ts --host 127.0.0.1 --port ${DEMO_PORT} --strictPort --bypass-lock`,
    url: `http://127.0.0.1:${DEMO_PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});
