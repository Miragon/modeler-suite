import { expect, test } from "@playwright/test";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { PNG_GROUND, pixelOf } from "./support/png.js";
import {
  downloadBytes,
  exportText,
  fileInput,
  openApp,
  openExample,
  readDownload,
  toast,
  webApp,
} from "./support/webapp.js";

const EXAMPLE_DOCUMENT = domainStorytellingNotation.exampleText;

/** The example's file name, after its title "Buying a cinema ticket". */
const FILE_BASE = "buying-a-cinema-ticket";

test.describe("web app: exports", () => {
  test("the exports download under the story's name and confirm with a toast", async ({ page }) => {
    await openApp(page);
    await openExample(page);

    for (const [id, fileName] of [
      ["export-png", `${FILE_BASE}.png`],
      ["export-svg", `${FILE_BASE}.svg`],
      ["export-egn", `${FILE_BASE}.egn`],
    ] as const) {
      const dropdown = await webApp(page).openMenu();
      const download = page.waitForEvent("download");
      await dropdown.locator(`[data-menu-id="${id}"]`).click();
      expect((await download).suggestedFilename()).toBe(fileName);
      await expect(toast(page, `Exported ${fileName}.`)).toHaveAttribute("data-status", "success");
    }
  });

  test("the PNG export lies on the canvas ground, #F9F7F7 (guide §10.7)", async ({ page }) => {
    await openApp(page);
    await openExample(page);

    const download = page.waitForEvent("download");
    await (await webApp(page).openMenu()).locator('[data-menu-id="export-png"]').click();
    const png = await downloadBytes(download);

    expect(await pixelOf(page, png)).toEqual(PNG_GROUND);
  });

  test("the SVG export is egon-core's picture of the story, without the chrome", async ({
    page,
  }) => {
    await openApp(page);
    await openExample(page);

    const download = page.waitForEvent("download");
    await (await webApp(page).openMenu()).locator('[data-menu-id="export-svg"]').click();
    const svg = await readDownload(download);
    expect(svg).toContain("<svg");
    expect(svg).toContain("Moviegoer");
    expect(svg).not.toContain("NaN");
    expect(svg).not.toContain("djs-palette");
    expect(svg).not.toContain('role="application"');
  });

  test("the EGN export holds the story and opens again as the same story", async ({ page }) => {
    await openApp(page);
    await openExample(page);

    const download = page.waitForEvent("download");
    await (await webApp(page).openMenu()).locator('[data-menu-id="export-egn"]').click();
    const egn = await readDownload(download);
    expect(egn).toBe(EXAMPLE_DOCUMENT);
    expect(egn).toBe(await exportText(page));

    await fileInput(page).setInputFiles({
      name: `${FILE_BASE}.egn`,
      mimeType: "",
      buffer: Buffer.from(egn),
    });
    await expect.poll(() => exportText(page)).toBe(egn);
    // Nothing changed, so there is nothing to undo.
    await expect(toast(page, "Story replaced")).toHaveCount(0);
  });
});
