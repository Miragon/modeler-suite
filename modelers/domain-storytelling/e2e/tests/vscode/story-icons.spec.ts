import { expect, test, type Page } from "@playwright/test";
import { VsCodeWebviewPage } from "@miragon/modeler-shell/testing";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { StoryIconsPage } from "../support/story-icons.js";
import { shippedWebview } from "./support/webview.js";

const EXAMPLE_DOCUMENT = domainStorytellingNotation.exampleText;

/** "Icons…" in the VS Code webview, against the shell's stand-in for VS Code's documents. */

const storyIcons = (page: Page) =>
  new StoryIconsPage(page, () => new VsCodeWebviewPage(page).openMenu());

const documentText = (page: Page) => page.evaluate(() => window.vscodeHost!.document.getText());

const canvasText = (page: Page) => page.evaluate(() => window.modeler!.exportText());

const editCount = (page: Page) => page.evaluate(() => window.vscodeHost!.host.appliedEdits.length);

const replaceText = (page: Page, text: string) =>
  page.evaluate((next) => {
    const { host, document } = window.vscodeHost!;
    host.replaceText(document, next);
  }, text);

test.describe("VS Code webview: Icons…", () => {
  test("Apply is one edit of the document, which VS Code's undo takes back", async ({ page }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    const icons = storyIcons(page);
    await icons.open();
    await icons.button("Factory").click();
    await icons.button("Remove Group").click();
    await icons.category("Work objects").click();
    await icons.button("Truck").click();
    expect(await editCount(page)).toBe(0);
    await icons.apply();

    await expect(icons.dialog).toBeHidden();
    await expect.poll(() => documentText(page)).toContain('"Truck": "<svg');
    expect(await documentText(page)).toBe(await canvasText(page));
    expect(await editCount(page)).toBe(1);
    await expect(icons.paletteEntry("Factory")).toBeVisible();

    await page.evaluate(() => window.vscodeHost!.host.undo(window.vscodeHost!.document));
    await expect.poll(() => canvasText(page)).toBe(EXAMPLE_DOCUMENT);
    await expect(icons.paletteEntry("Factory")).toHaveCount(0);
    await expect(icons.paletteEntry("Group")).toBeVisible();
  });

  test("a blank file offers the nine starter icons and is written by Apply, not by opening", async ({
    page,
  }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    await replaceText(page, "");
    await expect(storyIcons(page).paletteEntry("Conversation")).toBeVisible();
    await expect(storyIcons(page).paletteEntry("System")).toBeVisible();
    const dialog = storyIcons(page);
    await dialog.open();
    await dialog.apply();
    await expect(dialog.dialog).toBeHidden();
    await dialog.open();
    expect(await documentText(page)).toBe("");
    expect(await editCount(page)).toBe(0);
    await dialog.button("Robot").click();
    await dialog.apply();
    await expect.poll(() => documentText(page)).toContain('"Robot"');
    expect(await editCount(page)).toBe(1);
  });

  test("an invalid document closes the dialog and disables the entry", async ({ page }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    const dialog = storyIcons(page);
    await dialog.open();
    await replaceText(page, "{");
    await expect(dialog.dialog).toBeHidden();
    const dropdown = await new VsCodeWebviewPage(page).openMenu();
    await expect(dropdown.getByRole("menuitem", { name: "Icons…" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  test("the shipped bundle draws the glyphs and an own SVG under its content security policy", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await shippedWebview.open(page, {
      size: { width: 1280, height: 900 },
      requested: { theme: "dark" },
    });
    const dialog = storyIcons(page);
    await dialog.open();
    await dialog.chooseFile("Loading bay.svg");
    const preview = dialog.dialog.getByAltText("The icon as the canvas draws it");
    await expect(preview).toBeVisible();
    expect(await preview.evaluate((image: HTMLImageElement) => image.naturalWidth)).not.toBe(0);
    await dialog.apply();
    await expect(dialog.paletteEntry("Loading-bay")).toBeVisible();
    expect(await page.evaluate(() => window.__modelerShellVsCodeStub!.cspViolations())).toEqual([]);
    expect(await page.evaluate(() => window.__modelerShellVsCodeStub!.errors())).toEqual([]);
  });
});
