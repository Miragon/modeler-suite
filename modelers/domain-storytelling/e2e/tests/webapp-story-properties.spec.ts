import { expect, test, type Page } from "@playwright/test";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { StoryPropertiesPage } from "./support/story-properties.js";
import { exportText, openApp, openExample, readDownload, webApp } from "./support/webapp.js";

const EXAMPLE_DOCUMENT = domainStorytellingNotation.exampleText;

function storyProperties(page: Page): StoryPropertiesPage {
  return new StoryPropertiesPage(page, () => webApp(page).openMenu());
}

async function domainStory(page: Page): Promise<Record<string, unknown>> {
  return (JSON.parse(await exportText(page)) as { domainStory: Record<string, unknown> })
    .domainStory;
}

test.describe("web app: Story properties…", () => {
  test("the tab and the downloads take a new title at once, and one undo takes all of it back", async ({
    page,
  }) => {
    await openApp(page);
    await openExample(page);
    const properties = storyProperties(page);
    await properties.open();
    await expect(properties.field("Title")).toBeFocused();
    await expect(properties.field("Title")).toHaveValue("Buying a cinema ticket");
    await expect(properties.field("Granularity")).toHaveValue("fine-grained");

    await properties.field("Title").fill("Buying online");
    await properties.field("Description").fill("Without a cashier.");
    await properties.field("Description").press("Enter");
    await properties.field("Description").pressSequentially("The website does it.");
    await properties.field("Granularity").selectOption({ label: "Sea level" });
    await properties.field("Point in time").selectOption({ label: "To be" });
    await properties.field("Domain purity").selectOption({ label: "None" });
    await properties.apply();

    await expect(properties.dialog).toBeHidden();
    await expect(page).toHaveTitle("Buying online · Domain Storytelling Modeler");
    expect(await domainStory(page)).toMatchObject({
      title: "Buying online",
      description: "Without a cashier.\nThe website does it.",
      scope: { granularity: "sea-level", pointInTime: "to-be" },
    });
    const download = page.waitForEvent("download");
    await page.keyboard.press("ControlOrMeta+s");
    expect((await download).suggestedFilename()).toBe("buying-online.egn");
    expect(await readDownload(download)).toBe(await exportText(page));

    // The dialog returned the focus to the menu's button (guide §5.4); the canvas takes the undo key.
    await page.locator('.cd-shell-canvas svg[role="application"]').focus();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page).toHaveTitle("Buying a cinema ticket · Domain Storytelling Modeler");
    expect(await exportText(page)).toBe(EXAMPLE_DOCUMENT);
  });

  test("Enter in the title applies, Escape leaves the story and the focus as they were", async ({
    page,
  }) => {
    await openApp(page);
    await openExample(page);
    const properties = storyProperties(page);
    await properties.open();
    await properties.field("Title").fill("Not this one");
    await page.keyboard.press("Escape");
    await expect(properties.dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Menu" })).toBeFocused();
    expect(await exportText(page)).toBe(EXAMPLE_DOCUMENT);

    await properties.open();
    await properties.field("Title").fill("This one");
    await page.keyboard.press("Enter");
    await expect(properties.dialog).toBeHidden();
    expect((await domainStory(page))["title"]).toBe("This one");
  });

  for (const [label, value, field] of [
    ["Title", "Acme", "title"],
    ["Description", "What we know so far", "description"],
  ] as const) {
    test(`a new story with only a ${field} is kept over a reload`, async ({ page }) => {
      await openApp(page);
      await webApp(page).startNewDiagram();
      const properties = storyProperties(page);
      await properties.open();
      await properties.field(label).fill(value);
      await properties.apply();
      await expect(properties.dialog).toBeHidden();

      await page.reload();
      await webApp(page).waitUntilReady();
      await expect(webApp(page).startScreen()).toBeHidden();
      expect((await domainStory(page))[field]).toBe(value);
    });
  }

  test("a new story with only a scope is kept over a reload", async ({ page }) => {
    await openApp(page);
    await webApp(page).startNewDiagram();
    const properties = storyProperties(page);
    await properties.open();
    await properties.field("Domain purity").selectOption({ label: "Pure" });
    await properties.apply();
    await expect(properties.dialog).toBeHidden();

    await page.reload();
    await webApp(page).waitUntilReady();
    await expect(webApp(page).startScreen()).toBeHidden();
    expect((await domainStory(page))["scope"]).toEqual({ domainPurity: "pure" });
  });

  test("the form fits a narrow window, its scope one below the other", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await openApp(page);
    await openExample(page);
    const properties = storyProperties(page);
    await properties.open();
    const boxes = [];
    for (const label of ["Title", "Granularity", "Point in time", "Domain purity"])
      boxes.push((await properties.field(label).boundingBox())!);
    for (const box of boxes) {
      expect(box.x).toBeGreaterThanOrEqual(16);
      expect(box.x + box.width).toBeLessThanOrEqual(360 - 16);
    }
    expect(boxes[3]!.y).toBeGreaterThan(boxes[1]!.y);
  });
});
