import { test, expect } from "@playwright/test";
import { exportStableSvg, gotoApp, loadExample } from "./support/modeler";

/**
 * Golden-file check on the SVG export: the bundled example (fixed ids, fixed
 * geometry) serialises deterministically, so its SVG is a stable baseline. The
 * snapshot path is platform-neutral (see playwright.config.ts) so a single
 * committed baseline is valid on macOS and Linux CI. Regenerate with
 * `npm run test:e2e -w e2e -- --update-snapshots`.
 *
 * The labels wrap by the measured widths of their glyphs, so the export waits
 * until Geist has loaded. Headless Chromium on Linux hints the font and rounds
 * every advance to a whole pixel, so a line comes out wider than on macOS and
 * may break earlier; without hinting both measure alike.
 */
test.use({ launchOptions: { args: ["--font-render-hinting=none"] } });

test.describe("example export snapshot", () => {
  test("the bundled example renders to a stable SVG", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await gotoApp(page);
    await loadExample(page);
    await page.evaluate(async () => {
      await document.fonts.load("12px 'Geist Variable'");
      await document.fonts.ready;
    });

    // Park the pointer off-canvas so no element carries transient hover state
    // (exportStableSvg also strips hover/selected defensively).
    await page.mouse.move(0, 0);

    const svg = await exportStableSvg(page);
    expect(svg).toMatchSnapshot("example-topology.svg");
  });
});
