import { expect, test, type Page } from "@playwright/test";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { StoryIconsPage } from "./support/story-icons.js";
import { exportText, openApp, openExample, toast, webApp } from "./support/webapp.js";

const EXAMPLE_DOCUMENT = domainStorytellingNotation.exampleText;

const storyIcons = (page: Page) => new StoryIconsPage(page, () => webApp(page).openMenu());

async function iconNames(page: Page): Promise<{ actors: string[]; workObjects: string[] }> {
  const { iconSet } = JSON.parse(await exportText(page)) as {
    iconSet: { actors: object; workObjects: object };
  };
  return { actors: Object.keys(iconSet.actors), workObjects: Object.keys(iconSet.workObjects) };
}

test.describe("web app: Icons…", () => {
  test("an icon found by a search and an own SVG are in the palette at once, and draw", async ({
    page,
  }) => {
    await openApp(page);
    await openExample(page);
    const icons = storyIcons(page);
    await icons.open();
    await expect(icons.category("Actors")).toBeFocused();
    await icons.search().fill("lorry");
    await expect(icons.dialog.getByRole("status").getByText("1 icon matches")).toBeVisible();
    await icons.button("Truck").click();
    await icons.category("Work objects").click();
    await icons.chooseFile("Loading bay.svg");
    await expect(icons.dialog.getByLabel("Name")).toHaveValue("Loading-bay");
    await page.keyboard.press("Enter");
    await expect(icons.rows().last()).toHaveText("Loading-bay");
    await icons.apply();
    await expect(icons.dialog).toBeHidden();

    expect((await iconNames(page)).actors.at(-1)).toBe("Truck");
    expect((await iconNames(page)).workObjects.at(-1)).toBe("Loading-bay");
    await expect(icons.paletteEntry("Truck")).toBeVisible();
    await icons.paletteEntry("Loading-bay").click();
    await page.mouse.click(640, 700);
    await page.keyboard.press("Escape");
    expect(await exportText(page)).toContain('"type": "domainStory:workObjectLoading-bay"');
  });

  test("the keyboard moves an icon, takes one out and applies; Escape leaves the story alone", async ({
    page,
  }) => {
    await openApp(page);
    await openExample(page);
    const icons = storyIcons(page);
    await icons.open();
    await icons.button("Remove Person").click();
    await page.keyboard.press("Escape");
    await expect(icons.dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Menu" })).toBeFocused();
    expect(await exportText(page)).toBe(EXAMPLE_DOCUMENT);

    await icons.open();
    // From the choice into the list, whose first row starts with a button that is at its end.
    await page.keyboard.press("Tab");
    await expect(icons.button("Move Person up")).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(icons.rows()).toHaveText(["Group", "System", "Person"]);
    await expect(icons.button("Move Person down")).toBeFocused();
    await icons.button("Remove Group").focus();
    await page.keyboard.press("Space");
    await expect(icons.button("Remove System")).toBeFocused();
    await icons.apply();
    expect((await iconNames(page)).actors).toEqual(["System", "Person"]);
  });

  test("a new story with only another icon is kept over a reload", async ({ page }) => {
    await openApp(page);
    await webApp(page).startNewDiagram();
    const icons = storyIcons(page);
    await icons.open();
    await icons.button("Factory").click();
    await icons.apply();
    await expect(icons.dialog).toBeHidden();

    await page.reload();
    await webApp(page).waitUntilReady();
    await expect(webApp(page).startScreen()).toBeHidden();
    await expect(icons.paletteEntry("Factory")).toBeVisible();
  });

  test("the undo key after Apply keeps a story that replaced another, and its new icon", async ({
    page,
  }) => {
    await openApp(page);
    await openExample(page);
    await (await webApp(page).openMenu()).getByRole("menuitem", { name: "New diagram" }).click();
    await expect(toast(page, "Story replaced")).toBeVisible();
    const icons = storyIcons(page);
    await icons.open();
    await icons.button("Truck").click();
    await icons.apply();

    await expect(toast(page, "Story replaced")).toBeHidden();
    await page.locator('.cd-shell-canvas svg[role="application"]').focus();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(icons.paletteEntry("Truck")).toBeVisible();
    expect(await exportText(page)).not.toContain("Buying a cinema ticket");
  });

  for (const [width, height] of [
    [390, 844],
    [1280, 800],
  ] as const) {
    test(`a refused file says why in sight at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openApp(page);
      await openExample(page);
      const icons = storyIcons(page);
      await icons.open();
      await icons.chooseFile("bad.svg", "hello");
      await expect(icons.dialog.getByRole("alert")).toContainText("can't be read as SVG");
      await icons.expectAboveFooter(icons.dialog.getByRole("alert"));
    });
  }

  test("a refused name says why in sight, in a low window as well", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await openApp(page);
    await openExample(page);
    const icons = storyIcons(page);
    await icons.open();
    await icons.chooseFile("Person.svg");
    await icons.category("Actors").focus();
    await icons.apply();
    const name = icons.dialog.getByLabel("Name");
    await expect(name).toBeFocused();
    await icons.expectAboveFooter(name);
    await icons.expectAboveFooter(icons.dialog.getByRole("alert"));
  });

  test("adding icons and searching move nothing from under the pointer", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1000 });
    await openApp(page);
    await openExample(page);
    const icons = storyIcons(page);
    await icons.open();
    const own = icons.button("Choose SVG file…");
    const [team, before] = [icons.button("Team"), await own.boundingBox()];
    const place = await team.boundingBox();
    for (const name of ["Robot", "Desktop", "Pet"]) await icons.button(name).click();
    await expect(icons.rows()).toHaveCount(6);
    await expect(icons.rows().last()).toBeInViewport();
    expect(await team.boundingBox()).toEqual(place);
    await icons.search().fill("bank");
    expect(await own.boundingBox()).toEqual(before);
  });

  test("the dialog fits a phone, Apply in sight and nothing wider than the panel", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await openApp(page);
    await openExample(page);
    const icons = storyIcons(page);
    await icons.open();
    await expect(icons.button("Apply")).toBeInViewport({ ratio: 1 });
    const overflow = await icons.dialog
      .locator(".cd-shell-dialog-body")
      .evaluate((body) => body.scrollWidth - body.clientWidth);
    expect(overflow).toBe(0);
    // What the keyboard reaches comes to rest above the footer, not behind it.
    for (const control of [icons.button("Pet"), icons.dialog.getByLabel("Name")]) {
      await control.focus();
      await icons.expectAboveFooter(control);
    }
  });
});
