import { expect, test, type Page } from "@playwright/test";
import { VsCodeWebviewPage } from "@miragon/modeler-shell/testing";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";

const EXAMPLE_DOCUMENT = domainStorytellingNotation.exampleText;
const EMPTY_DOCUMENT = domainStorytellingNotation.newModelText("");
const withExampleInserted = domainStorytellingNotation.withExampleInserted;

/**
 * The webview and the extension's document plumbing (`registerModelerEditor` of the shell, with the
 * story editor's options) together, against the shell's stand-in for VS Code's documents: what the
 * canvas does reaches the document as a minimal edit, and what happens to the document reaches the
 * canvas. A real VS Code runs the same in CI's smoke test.
 */

const MOVIEGOER = "shape_moviegoer";
const CASHIER = "shape_cashier";
const MOVIEGOER_LINE = '        "name": "Moviegoer",';

function documentText(page: Page): Promise<string> {
  return page.evaluate(() => window.vscodeHost!.document.getText());
}

function canvasText(page: Page): Promise<string> {
  return page.evaluate(() => window.modeler!.exportText());
}

function appliedEdits(page: Page): Promise<Array<{ startLine: number; text: string }>> {
  return page.evaluate(() =>
    window.vscodeHost!.host.appliedEdits.map((edit) => ({
      startLine: edit.range.start.line,
      text: edit.text,
    })),
  );
}

function postedTypes(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    window.vscodeHost!.panel.posted.map((message) => (message as { type: string }).type),
  );
}

function nameOnCanvas(page: Page, id: string): Promise<string | undefined> {
  return page.evaluate(
    (elementId) =>
      window
        .modeler!.diagram.get<{
          get(id: string): { businessObject?: { name?: string } } | undefined;
        }>("elementRegistry")
        .get(elementId)?.businessObject?.name,
    id,
  );
}

function shapeCount(page: Page): Promise<number> {
  return page.locator(".cd-shell-canvas .djs-shape[data-element-id]").count();
}

/** A double-click opens egon-core's label editor; Enter commits what was typed. */
async function rename(page: Page, id: string, name: string): Promise<void> {
  await page.locator(`.djs-shape[data-element-id="${id}"]`).dblclick();
  await page.waitForFunction(
    () => document.activeElement?.classList.contains("djs-direct-editing-content") === true,
  );
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type(name);
  await page.keyboard.press("Enter");
}

/** A point of the canvas, in its lower right part, that no element and no chrome covers. */
async function emptySpot(page: Page): Promise<{ x: number; y: number }> {
  return page.evaluate(() => {
    const slot = document.querySelector(".cd-shell-canvas")!.getBoundingClientRect();
    for (let y = slot.top + slot.height * 0.6; y < slot.bottom - 40; y += 24) {
      for (let x = slot.left + slot.width * 0.6; x < slot.right - 40; x += 24) {
        const hit = document.elementFromPoint(x, y);
        if (hit?.closest('svg[role="application"]') && !hit.closest(".djs-element")) {
          return { x, y };
        }
      }
    }
    throw new Error("the canvas has no empty spot");
  });
}

const undo = (page: Page) =>
  page.evaluate(() => window.vscodeHost!.host.undo(window.vscodeHost!.document));
const redo = (page: Page) =>
  page.evaluate(() => window.vscodeHost!.host.redo(window.vscodeHost!.document));

test.describe("VS Code webview: the document both ways", () => {
  test("a label typed on the canvas rewrites only its name line, whose echo is not imported", async ({
    page,
  }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    await rename(page, MOVIEGOER, "Film fan");

    await expect.poll(() => documentText(page)).not.toBe(EXAMPLE_DOCUMENT);
    expect(await appliedEdits(page)).toEqual([
      {
        startLine: EXAMPLE_DOCUMENT.split("\n").indexOf(MOVIEGOER_LINE),
        text: '        "name": "Film fan",\n',
      },
    ]);
    expect(await documentText(page)).toBe(await canvasText(page));
    expect(await postedTypes(page)).not.toContain("update");
  });

  test("a move on the canvas is one edit of the lines it changes, and no update comes back", async ({
    page,
  }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    const box = (await page.locator(`.djs-shape[data-element-id="${MOVIEGOER}"]`).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 60, { steps: 8 });
    await page.mouse.up();

    await expect.poll(() => documentText(page)).not.toBe(EXAMPLE_DOCUMENT);
    const [edit, ...more] = await appliedEdits(page);
    expect(more).toEqual([]);
    // The lines before and after the changed ones stay untouched.
    expect(edit!.startLine).toBeGreaterThan(0);
    expect(edit!.text.split("\n").length).toBeLessThan(
      EXAMPLE_DOCUMENT.split("\n").length - edit!.startLine,
    );
    expect(await documentText(page)).toBe(await canvasText(page));
    expect(await postedTypes(page)).not.toContain("update");
  });

  test("a change in the text editor reaches the canvas", async ({ page }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    await page.evaluate(
      (text) => {
        const { host, document } = window.vscodeHost!;
        host.replaceText(document, text);
      },
      EXAMPLE_DOCUMENT.replace('"name": "Cashier"', '"name": "Clerk"'),
    );

    await expect.poll(() => nameOnCanvas(page, CASHIER)).toBe("Clerk");
    await expect(page.locator(`.djs-shape[data-element-id="${CASHIER}"]`)).toContainText("Clerk");
    expect(await appliedEdits(page)).toEqual([]);
  });

  test("undo and redo in VS Code take the canvas back and forth, one canvas change per step", async ({
    page,
  }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    await rename(page, MOVIEGOER, "Film fan");
    await expect.poll(() => documentText(page)).toContain('"name": "Film fan"');
    await rename(page, MOVIEGOER, "Cinephile");
    await expect.poll(() => documentText(page)).toContain('"name": "Cinephile"');

    expect(await undo(page)).toBe(true);
    await expect.poll(() => nameOnCanvas(page, MOVIEGOER)).toBe("Film fan");
    expect(await undo(page)).toBe(true);
    await expect.poll(() => nameOnCanvas(page, MOVIEGOER)).toBe("Moviegoer");
    expect(await documentText(page)).toBe(EXAMPLE_DOCUMENT);
    expect(await redo(page)).toBe(true);
    await expect.poll(() => nameOnCanvas(page, MOVIEGOER)).toBe("Film fan");
    expect(await appliedEdits(page)).toHaveLength(2);
  });

  test("what the user copied survives an undo in VS Code, and pastes into the story", async ({
    page,
  }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    await page.locator(`.djs-shape[data-element-id="${MOVIEGOER}"]`).click();
    await page.keyboard.press("ControlOrMeta+c");
    await rename(page, CASHIER, "Clerk");
    await expect.poll(() => documentText(page)).toContain('"name": "Clerk"');
    expect(await undo(page)).toBe(true);
    await expect.poll(() => nameOnCanvas(page, CASHIER)).toBe("Cashier");
    const shapesBefore = await shapeCount(page);

    const spot = await emptySpot(page);
    await page.mouse.click(spot.x, spot.y);
    await page.keyboard.press("ControlOrMeta+v");
    await page.mouse.move(spot.x + 8, spot.y + 8, { steps: 4 });
    await page.mouse.click(spot.x + 8, spot.y + 8);

    await expect.poll(() => shapeCount(page)).toBe(shapesBefore + 1);
    await expect
      .poll(async () => (await documentText(page)).split('"name": "Moviegoer"').length - 1)
      .toBe(2);
  });

  test("Insert example is one edit the canvas imports and fits, and one undo step", async ({
    page,
  }) => {
    await new VsCodeWebviewPage(page).open({ host: true, document: "empty" });
    const hint = page.locator(".cd-shell-hint");
    await hint.getByRole("button", { name: "Insert example" }).click();

    await expect(page.locator(`.djs-shape[data-element-id="${MOVIEGOER}"]`)).toBeVisible();
    await expect(hint).toBeHidden();
    expect(await documentText(page)).toBe(withExampleInserted(EMPTY_DOCUMENT));
    expect(await appliedEdits(page)).toHaveLength(1);

    await undo(page);
    await expect(hint).toBeVisible();
    expect(await documentText(page)).toBe(EMPTY_DOCUMENT);
    await expect.poll(() => shapeCount(page)).toBe(0);
  });

  test("a file of zero bytes opens as the empty story and stays untouched until the first edit", async ({
    page,
  }) => {
    await new VsCodeWebviewPage(page).open({ host: true, document: "blank" });
    const hint = page.locator(".cd-shell-hint");

    await expect(hint).toBeVisible();
    expect(await shapeCount(page)).toBe(0);
    expect(await canvasText(page)).toBe(EMPTY_DOCUMENT);
    await page.waitForTimeout(200);
    expect(await appliedEdits(page)).toEqual([]);
    expect(await documentText(page)).toBe("");

    await hint.getByRole("button", { name: "Insert example" }).click();
    await expect(page.locator(`.djs-shape[data-element-id="${MOVIEGOER}"]`)).toBeVisible();
    expect(await documentText(page)).toBe(EXAMPLE_DOCUMENT);
    expect(await appliedEdits(page)).toHaveLength(1);

    await undo(page);
    await expect(hint).toBeVisible();
    expect(await documentText(page)).toBe("");
  });

  test("a file with an activity to a missing element stays as it is until the first edit, and undo brings the activity back", async ({
    page,
  }) => {
    const damaged = EXAMPLE_DOCUMENT.replace('"target": "shape_cashier"', '"target": "shape_gone"');
    await new VsCodeWebviewPage(page).open({ host: true, document: "damaged" });
    await expect(page.locator(`.djs-shape[data-element-id="${MOVIEGOER}"]`)).toBeVisible();
    expect(await canvasText(page)).not.toContain("shape_gone");
    await page.waitForTimeout(200);
    expect(await appliedEdits(page)).toEqual([]);
    expect(await documentText(page)).toBe(damaged);

    await rename(page, MOVIEGOER, "Film fan");
    await expect.poll(() => documentText(page)).not.toContain("shape_gone");
    expect(await appliedEdits(page)).toHaveLength(1);

    expect(await undo(page)).toBe(true);
    expect(await documentText(page)).toBe(damaged);
  });

  test("an edit VS Code refuses takes the canvas back to the document", async ({ page }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    await page.evaluate(() => {
      window.vscodeHost!.document.readOnly = true;
    });
    await rename(page, MOVIEGOER, "Film fan");

    await expect.poll(() => postedTypes(page)).toContain("update");
    await expect.poll(() => nameOnCanvas(page, MOVIEGOER)).toBe("Moviegoer");
    expect(await documentText(page)).toBe(EXAMPLE_DOCUMENT);
    expect(await appliedEdits(page)).toEqual([]);
  });

  test("a change that leaves the story as it was keeps the document's own formatting", async ({
    page,
  }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    const reformatted = JSON.stringify(JSON.parse(EXAMPLE_DOCUMENT), null, 4);
    await page.evaluate((text) => {
      const { host, document } = window.vscodeHost!;
      host.replaceText(document, text);
    }, reformatted);
    await expect.poll(() => postedTypes(page)).toContain("update");
    await page.waitForTimeout(200);
    expect(await documentText(page)).toBe(reformatted);
    expect(await appliedEdits(page)).toEqual([]);

    await rename(page, MOVIEGOER, "Film fan");
    await expect.poll(() => documentText(page)).toContain('"name": "Film fan"');
    expect(await documentText(page)).toBe(await canvasText(page));
  });

  test("a save posts nothing to the canvas", async ({ page }) => {
    await new VsCodeWebviewPage(page).open({ host: true });
    const before = await postedTypes(page);

    await page.evaluate(() => window.vscodeHost!.host.save(window.vscodeHost!.document));
    await page.waitForTimeout(100);

    expect(await postedTypes(page)).toEqual(before);
  });
});
