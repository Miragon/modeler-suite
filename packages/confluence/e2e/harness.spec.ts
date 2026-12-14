import { expect, test, type FrameLocator, type Locator, type Page } from "@playwright/test";

/**
 * A notation's editor in the local harness, as the Forge app mounts it in a Confluence frame: it
 * saves to the model's custom content, follows another open copy, locks for a reader, opens full
 * screen and keeps its picture. Every project runs it against one notation's harness build.
 */

const editorOf = (page: Page): FrameLocator => page.frameLocator("#macro");
const shapesOf = (frame: FrameLocator): Locator =>
  frame.locator(".djs-element.djs-shape:not(.djs-frame)");

let modelCount = 0;
const newModel = (prefix = "e2e"): string => `${prefix}-${Date.now()}-${modelCount++}`;

async function openModel(page: Page, model: string): Promise<FrameLocator> {
  await page.goto(`/?model=${model}`);
  const frame = editorOf(page);
  await frame.locator(".djs-container").waitFor();
  await expect(frame.locator(".cd-shell")).toBeVisible();
  return frame;
}

/**
 * Places a first element as a user without the mouse does: Enter on the palette's first entry that
 * creates something (the shell's keyboard creation every notation offers), then Escape out of the
 * label editor it may open.
 */
async function placeFirstElement(page: Page, frame: FrameLocator): Promise<void> {
  const before = await shapesOf(frame).count();
  const entries = await frame
    .locator('[data-chrome="palette"] [data-action]')
    .evaluateAll((elements) =>
      elements
        .filter(
          (element) => element.closest("[data-group]")?.getAttribute("data-group") !== "tools",
        )
        .map((element) => element.getAttribute("data-action") ?? ""),
    );
  const action = entries.find((entry) => !/tool|hand|lasso|space|connect/i.test(entry));
  if (!action) throw new Error(`The palette offers nothing to place: ${entries.join(", ")}`);
  await frame.locator(`[data-chrome="palette"] [data-action="${action}"]`).focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => shapesOf(frame).count()).toBeGreaterThan(before);
  await page.keyboard.press("Escape");
}

const versionOf = (page: Page): Locator => page.locator("#version");

test("saves an edit as the model's next version", async ({ page }) => {
  const frame = await openModel(page, newModel());
  await expect(versionOf(page)).toHaveText("version 1");
  await placeFirstElement(page, frame);
  await expect(versionOf(page)).toHaveText(/version [2-9]/, { timeout: 15_000 });
});

test("follows an edit in another open copy of the model", async ({ page, context }) => {
  const model = newModel();
  const frame = await openModel(page, model);
  const other = await context.newPage();
  const otherFrame = await openModel(other, model);
  const before = await shapesOf(otherFrame).count();
  await placeFirstElement(page, frame);
  await expect
    .poll(() => shapesOf(otherFrame).count(), { timeout: 15_000 })
    .toBeGreaterThan(before);
});

test("locks the model for a reader without edit rights", async ({ page }) => {
  const frame = await openModel(page, newModel("readonly"));
  await expect(frame.locator(".cd-shell")).toHaveAttribute("data-readonly", "");
  await expect(frame.getByRole("button", { name: "Insert example" })).toBeHidden();
});

test("opens the model full screen and closes it again", async ({ page }) => {
  const frame = await openModel(page, newModel());
  await frame.getByRole("button", { name: "Full screen" }).click();
  const modal = page.frameLocator("#modal iframe");
  await expect(modal.locator(".djs-container")).toBeVisible();
  await modal.getByRole("button", { name: /full screen/i }).click();
  await expect(page.locator("#modal")).toHaveCount(0);
});

test("keeps a picture of the model for page exports once its saves have settled", async ({
  page,
}) => {
  const frame = await openModel(page, newModel());
  await placeFirstElement(page, frame);
  await expect(page.locator("#preview")).toBeVisible({ timeout: 40_000 });
});

test("renders the picture of a model opened without one, as one created from the space page", async ({
  page,
}) => {
  await openModel(page, newModel());
  await expect(page.locator("#preview")).toBeVisible({ timeout: 20_000 });
});
