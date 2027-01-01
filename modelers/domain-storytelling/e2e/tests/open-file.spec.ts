import { expect, test, type Page } from "@playwright/test";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { exportText, fileInput, openApp, openExample, shapes, toast } from "./support/webapp.js";

const EXAMPLE_DOCUMENT = domainStorytellingNotation.exampleText;

/** A story as egon.io 1.x wrote it: the icon set and the element list each as JSON text. */
const DST_STORY = JSON.stringify({
  domain: JSON.stringify({ name: "", actors: {}, workObjects: {} }),
  dst: JSON.stringify([
    { id: "shape_guest", type: "domainStory:actorPerson", name: "Guest", x: 100, y: 100 },
    { id: "shape_host", type: "domainStory:actorPerson", name: "Host", x: 400, y: 100 },
    {
      id: "connection_greets",
      type: "domainStory:activity",
      name: "greets",
      number: 1,
      source: "shape_guest",
      target: "shape_host",
      waypoints: [
        { x: 138, y: 138 },
        { x: 438, y: 138 },
      ],
    },
    { info: "A guest greets the host." },
    { version: "1.5.0" },
  ]),
});

function dangerToasts(page: Page) {
  return page.locator('[data-chrome="toasts"] [data-status="danger"]');
}

test.describe("web app: opening a file", () => {
  test("a blank .egn file opens as the empty story instead of an error", async ({ page }) => {
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog.message());
      void dialog.accept();
    });
    await openApp(page);
    await openExample(page);

    await fileInput(page).setInputFiles({
      name: "blank.egn",
      mimeType: "",
      buffer: Buffer.from("\n"),
    });

    await expect(shapes(page)).toHaveCount(0);
    await expect(toast(page, "Story replaced")).toBeVisible();
    await expect(dangerToasts(page)).toHaveCount(0);
    expect(dialogs).toEqual([]);
  });

  for (const fileName of ["greeting.dst", "greeting.egn"]) {
    test(`an egon.io story in the older DST format opens from ${fileName}, as EGN 4.0.0`, async ({
      page,
    }) => {
      await openApp(page);
      await openExample(page);

      await fileInput(page).setInputFiles({
        name: fileName,
        mimeType: "",
        buffer: Buffer.from(DST_STORY),
      });

      await expect(shapes(page)).toHaveCount(2);
      await expect(dangerToasts(page)).toHaveCount(0);
      const story = JSON.parse(await exportText(page)) as {
        domainStory: { version: string; businessObjects: Array<{ name?: string }> };
      };
      expect(story.domainStory.version).toBe("4.0.0");
      expect(story.domainStory.businessObjects.map((element) => element.name)).toEqual(
        expect.arrayContaining(["Guest", "Host", "greets"]),
      );
    });
  }

  test("a file that is no domain story shows a danger toast and keeps the story", async ({
    page,
  }) => {
    await openApp(page);
    await openExample(page);

    await fileInput(page).setInputFiles({
      name: "bad.egn",
      mimeType: "",
      buffer: Buffer.from('{"domainStory":5}'),
    });

    await expect(
      toast(page, "Couldn't read “bad.egn”. Check that it contains a valid domain story."),
    ).toHaveAttribute("data-status", "danger");
    expect(await exportText(page)).toBe(EXAMPLE_DOCUMENT);
  });

  test("a file with an activity to a missing element opens with the loss in the problems list", async ({
    page,
  }) => {
    await openApp(page);
    await openExample(page);
    const text = EXAMPLE_DOCUMENT.replace('"target": "shape_cashier"', '"target": "shape_gone"');
    const line = text.split("\n").findIndex((candidate) => candidate.includes("shape_gone")) + 1;

    await fileInput(page).setInputFiles({
      name: "damaged.egn",
      mimeType: "",
      buffer: Buffer.from(text),
    });

    await expect(
      toast(page, "Imported with 1 warning. Details under “1 problem” bottom left."),
    ).toHaveAttribute("data-status", "warning");
    expect(await exportText(page)).not.toContain("shape_gone");
    const pill = page.locator('[data-chrome="problems"]');
    await expect(pill).toHaveText("1 problem");
    await pill.click();
    const list = page.locator('[data-chrome="problems-popover"]');
    await expect(list.locator(".cd-shell-problem-message")).toHaveText([
      /leads to "shape_gone", which is not in the story: .* saving drops it\.$/,
    ]);
    await expect(list.locator(".cd-shell-problem-location")).toHaveText([
      `Line ${line} · "target": "shape_gone",`,
    ]);
  });
});
