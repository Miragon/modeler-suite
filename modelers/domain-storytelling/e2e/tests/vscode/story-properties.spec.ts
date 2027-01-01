import { expect, test, type Page } from "@playwright/test";
import { VsCodeWebviewPage } from "@miragon/modeler-shell/testing";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { StoryPropertiesPage } from "../support/story-properties.js";

const EXAMPLE_DOCUMENT = domainStorytellingNotation.exampleText;

/** "Story properties…" in the VS Code webview, against the shell's stand-in for VS Code's documents. */

function storyProperties(page: Page): StoryPropertiesPage {
  return new StoryPropertiesPage(page, () => new VsCodeWebviewPage(page).openMenu());
}

function documentText(page: Page): Promise<string> {
  return page.evaluate(() => window.vscodeHost!.document.getText());
}

function canvasText(page: Page): Promise<string> {
  return page.evaluate(() => window.modeler!.exportText());
}

const editCount = (page: Page) => page.evaluate(() => window.vscodeHost!.host.appliedEdits.length);

const replaceText = (page: Page, text: string) =>
  page.evaluate((next) => {
    const { host, document } = window.vscodeHost!;
    host.replaceText(document, next);
  }, text);

test.describe("VS Code webview: Story properties…", () => {
  test("Apply is one edit of the document, which VS Code's undo takes back", async ({ page }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    const properties = storyProperties(page);
    await properties.open();
    await properties.field("Title").fill("Buying online");
    await properties.field("Point in time").selectOption({ label: "To be" });
    await properties.apply();

    await expect(properties.dialog).toBeHidden();
    await expect.poll(() => documentText(page)).toContain('"title": "Buying online"');
    expect(await documentText(page)).toContain('"pointInTime": "to-be"');
    expect(await documentText(page)).toBe(await canvasText(page));
    expect(await editCount(page)).toBe(1);

    await page.evaluate(() => window.vscodeHost!.host.undo(window.vscodeHost!.document));
    await expect.poll(() => canvasText(page)).toBe(EXAMPLE_DOCUMENT);
    expect(await documentText(page)).toBe(EXAMPLE_DOCUMENT);
  });

  test("Apply without a change writes nothing", async ({ page }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    const properties = storyProperties(page);
    await properties.open();
    await properties.apply();
    await expect(properties.dialog).toBeHidden();
    // An edit posted for Apply would come before the one of this change.
    await properties.open();
    await properties.field("Title").fill("Next");
    await properties.apply();
    await expect.poll(() => documentText(page)).toContain('"title": "Next"');
    expect(await editCount(page)).toBe(1);
  });

  test("a change of the document closes the dialog", async ({ page }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    const properties = storyProperties(page);
    await properties.open();
    const changed = EXAMPLE_DOCUMENT.replace("Buying a cinema ticket", "From the text editor");
    await replaceText(page, changed);
    await expect(properties.dialog).toBeHidden();
    expect(await documentText(page)).toBe(changed);
  });

  test("an invalid document closes the dialog and disables the entry", async ({ page }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    const properties = storyProperties(page);
    await properties.open();
    await replaceText(page, "{");
    await expect(properties.dialog).toBeHidden();

    const dropdown = await new VsCodeWebviewPage(page).openMenu();
    const entry = dropdown.getByRole("menuitem", { name: "Story properties…" });
    await expect(entry).toHaveAttribute("aria-disabled", "true");
    await entry.click({ force: true });
    await expect(properties.dialog).toHaveCount(0);
  });
});
