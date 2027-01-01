import { expect, test, type Page } from "@playwright/test";
import { VsCodeWebviewPage } from "@miragon/modeler-shell/testing";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { ReplayPage } from "../support/replay.js";

const EXAMPLE_DOCUMENT = domainStorytellingNotation.exampleText;

/** "Replay story" in the VS Code webview, against the shell's stand-in for VS Code's documents. */

function replayOf(page: Page): ReplayPage {
  return new ReplayPage(page, () => new VsCodeWebviewPage(page).openMenu());
}

function documentText(page: Page): Promise<string> {
  return page.evaluate(() => window.vscodeHost!.document.getText());
}

const editCount = (page: Page) => page.evaluate(() => window.vscodeHost!.host.appliedEdits.length);

const replaceText = (page: Page, text: string) =>
  page.evaluate((next) => {
    const { host, document } = window.vscodeHost!;
    host.replaceText(document, next);
  }, text);

test.describe("VS Code webview: Replay story", () => {
  test("tells the story by keys and writes nothing", async ({ page }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    const replay = replayOf(page);
    await replay.start();
    await expect(replay.button("Next sentence")).toBeFocused();
    await replay.expectClear();
    await page.keyboard.press("PageDown");
    await replay.expectAt("2 of 2");
    await replay.expectClear();
    await page.keyboard.press("Escape");
    await expect(replay.bar).toBeHidden();
    await expect(replay.canvas).toBeFocused();
    expect(await editCount(page)).toBe(0);
    expect(await documentText(page)).toBe(EXAMPLE_DOCUMENT);
  });

  test("a change of the document ends it", async ({ page }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    const replay = replayOf(page);
    await replay.start();
    await replaceText(page, EXAMPLE_DOCUMENT.replace("Two seats", "Three seats"));
    await expect(replay.bar).toBeHidden();
    await expect(replay.canvas).toBeFocused();
  });

  test("starts on a story that is read-only, because its text is invalid", async ({ page }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    await replaceText(page, "{");
    const replay = replayOf(page);
    const dropdown = await new VsCodeWebviewPage(page).openMenu();
    await expect(dropdown.getByRole("menuitem", { name: "Story properties…" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await page.keyboard.press("Escape");
    await replay.start();
    await replay.button("Next sentence").click();
    await replay.expectAt("2 of 2");
  });

  for (const [width, height] of [
    [390, 640],
    [600, 500],
    [820, 600],
  ] as const) {
    test(`the bar and the sentence are clear of the chrome at ${width} px`, async ({ page }) => {
      await new VsCodeWebviewPage(page).open({ host: true, size: { width, height } });
      const replay = replayOf(page);
      await replay.start();
      await replay.expectClear();
      await page.keyboard.press("ArrowRight");
      await replay.expectAt("2 of 2");
      await replay.expectClear();
    });
  }
});
