import { expect, test, type Page } from "@playwright/test";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { ReplayPage } from "./support/replay.js";
import {
  downloadBytes,
  exportText,
  fileInput,
  openApp,
  openExample,
  toast,
  webApp,
} from "./support/webapp.js";

const EXAMPLE_DOCUMENT = domainStorytellingNotation.exampleText;
const SECOND_ACTIVITY = "connection_hands";
const GROUP = "shape_box_office";

function replayOf(page: Page): ReplayPage {
  return new ReplayPage(page, () => webApp(page).openMenu());
}

async function newDiagram(page: Page): Promise<void> {
  await (await webApp(page).openMenu()).getByRole("menuitem", { name: "New diagram" }).click();
}

test.describe("web app: Replay story", () => {
  test("tells the example from the menu by buttons and keys, and leaves the story as it was", async ({
    page,
  }) => {
    await openApp(page);
    await openExample(page);
    const replay = replayOf(page);
    await replay.start();
    await expect(page.locator('[role="menu"]')).toBeHidden();
    await expect(replay.button("Next sentence")).toBeFocused();
    await expect(page.getByRole("status").filter({ hasText: "Sentence 1 of 2" })).toHaveText(
      "Sentence 1 of 2. Moviegoer asks for Two seats at Cashier",
    );
    await expect(replay.element(SECOND_ACTIVITY)).toBeHidden();
    await expect(replay.button("Previous sentence")).toHaveAttribute("aria-disabled", "true");

    await replay.button("Next sentence").click();
    await replay.expectAt("2 of 2");
    await expect(replay.element(SECOND_ACTIVITY)).toBeVisible();
    await expect(replay.button("Next sentence")).toHaveAttribute("aria-disabled", "true");
    await expect(replay.button("Next sentence")).toBeFocused();

    await page.keyboard.press("Home");
    await replay.expectAt("1 of 2");
    await expect(replay.element(GROUP)).toBeHidden();
    await replay.button("Show groups").click();
    await expect(replay.element(GROUP)).toBeVisible();

    await expect(await replay.menuEntry()).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("Escape");
    await expect(replay.bar).toBeVisible();

    await replay.canvas.focus();
    await page.keyboard.press("ArrowRight");
    await replay.expectAt("2 of 2");
    await page.keyboard.press("Escape");
    await expect(replay.bar).toBeHidden();
    await expect(replay.canvas).toBeFocused();
    expect(await exportText(page)).toBe(EXAMPLE_DOCUMENT);
  });

  test("the menu's entry ends it too, and is disabled for a story without a sentence", async ({
    page,
  }) => {
    await openApp(page);
    await openExample(page);
    const replay = replayOf(page);
    await replay.start();
    await (await replay.menuEntry()).click();
    await expect(replay.bar).toBeHidden();
    await page.keyboard.press("Escape");

    await newDiagram(page);
    const entry = await replay.menuEntry();
    await expect(entry).toHaveAttribute("aria-disabled", "true");
    await entry.click({ force: true });
    await expect(replay.bar).toHaveCount(0);
  });

  test("an edit ends it, and another story does", async ({ page }) => {
    await openApp(page);
    await openExample(page);
    const replay = replayOf(page);
    await replay.start();
    await replay.element("shape_moviegoer").click();
    await page.keyboard.press("ArrowUp");
    await expect(replay.bar).toBeHidden();
    await expect(replay.element(SECOND_ACTIVITY)).toBeVisible();

    await replay.start();
    await newDiagram(page);
    await expect(replay.bar).toBeHidden();
  });

  test("the picture shows the whole story while it runs", async ({ page }) => {
    await openApp(page);
    await openExample(page);
    const replay = replayOf(page);
    const svg = async () => {
      const download = page.waitForEvent("download");
      await (
        await webApp(page).openMenu()
      )
        .getByRole("menuitem", { name: "Export as SVG" })
        .click();
      const text = (await downloadBytes(download)).toString("utf8");
      return text.replaceAll(/(marker-activity-[^-"]+-[^-"]+-)\w+/g, "$1");
    };
    const before = await svg();
    await replay.start();
    expect(await svg()).toBe(before);
    await expect(replay.bar).toBeVisible();
  });

  for (const [width, height] of [
    [390, 844],
    [600, 700],
    [820, 600],
    [1440, 900],
  ] as const) {
    test(`the bar and the sentence are clear of the chrome at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openApp(page);
      await openExample(page);
      const replay = replayOf(page);
      await replay.start();
      await replay.expectClear();
      await page.keyboard.press("ArrowRight");
      await replay.expectAt("2 of 2");
      await replay.expectClear();
    });
  }

  for (const [width, height] of [
    [390, 844],
    [1280, 800],
  ] as const) {
    test(`the bar keeps clear of the offer to undo a replaced story at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await openApp(page);
      await openExample(page);
      await fileInput(page).setInputFiles({
        name: "other.egn",
        mimeType: "application/json",
        buffer: Buffer.from(EXAMPLE_DOCUMENT.replace("Buying a cinema ticket", "Another story")),
      });
      const offer = toast(page, "Story replaced");
      await expect(offer).toBeVisible();

      const replay = replayOf(page);
      await replay.start();
      await expect(() => replay.expectClear()).toPass();
      await replay.expectReachable();
      await replay.button("Next sentence").click();
      await replay.expectAt("2 of 2");
      expect(await exportText(page)).toContain("Another story");

      const above = (await replay.bar.boundingBox())!.y;
      await offer.getByRole("button", { name: "Close" }).click();
      await expect.poll(async () => (await replay.bar.boundingBox())!.y).toBeGreaterThan(above);
      await replay.expectClear();
    });
  }

  test("the bar follows a window that becomes narrow, the sentence in view", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openApp(page);
    await openExample(page);
    const replay = replayOf(page);
    await replay.start();
    await page.setViewportSize({ width: 390, height: 700 });
    await expect(() => replay.expectClear()).toPass();
  });
});
