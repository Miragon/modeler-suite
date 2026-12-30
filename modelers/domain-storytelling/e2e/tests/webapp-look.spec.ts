import { expect, test, type Locator, type Page } from "@playwright/test";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { linkTo, openApp, openExample } from "./support/webapp.js";

/** The example with as many work object icons as a story from egon.io easily brings. */
function storyWithIcons(count: number): string {
  const story = JSON.parse(domainStorytellingNotation.exampleText) as {
    iconSet: { workObjects: Record<string, string> };
  };
  const artwork = story.iconSet.workObjects["Document"]!;
  for (let index = 1; index < count; index += 1)
    story.iconSet.workObjects[`Object${index}`] = artwork;
  return JSON.stringify(story, null, 2);
}

function palette(page: Page): Locator {
  return page.locator(".djs-palette");
}

function entry(page: Page, name: string): Locator {
  return palette(page).getByRole("button", { name, exact: true });
}

function element(page: Page, id: string): Locator {
  return page.locator(`[data-element-id="${id}"] .djs-hit`).first();
}

/** The value of a role as the browser resolves it in the place of `where`. */
function roleAt(where: Locator, role: string): Promise<string> {
  return where.evaluate((node, name) => {
    const probe = document.createElement("i");
    probe.style.color = `var(${name})`;
    node.append(probe);
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  }, role);
}

test.describe("web app: the look of the suite", () => {
  test("a palette with 20 icons at 700 px starts with the tools and scrolls to the last entry", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 700, height: 800 });
    await openApp(page, await linkTo(storyWithIcons(20)));
    await expect(palette(page)).toHaveAttribute("data-hidden-entries", "end");
    for (const tool of ["Lasso", "Hand", "Space", "Person"])
      await expect(entry(page, tool)).toBeInViewport({ ratio: 1 });
    await expect(entry(page, "Group frame")).not.toBeInViewport();

    await entry(page, "Lasso").hover();
    await page.mouse.wheel(0, 4000);

    await expect(palette(page)).toHaveAttribute("data-hidden-entries", "start");
    await expect(entry(page, "Group frame")).toBeInViewport({ ratio: 1 });
  });

  test("the arrow keys bring each entry of the palette clear of its fades on a phone", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    await openExample(page);
    await entry(page, "Lasso").focus();
    const focusedIsClear = () =>
      palette(page).evaluate((island) => {
        const focused = document.activeElement!;
        const [outer, box] = [island.getBoundingClientRect(), focused.getBoundingClientRect()];
        const hidden = island.getAttribute("data-hidden-entries") ?? "";
        const start = outer.left + (hidden.includes("start") ? 32 : 0);
        const end = outer.right - (hidden.includes("end") ? 32 : 0);
        return island.contains(focused) && box.left >= start && box.right <= end;
      });
    for (const key of [...Array(11).fill("ArrowRight"), ...Array(10).fill("ArrowLeft")]) {
      await page.keyboard.press(key as string);
      await expect.poll(focusedIsClear).toBe(true);
    }
  });

  for (const [width, height] of [
    [390, 844],
    [1280, 800],
  ] as const) {
    test(`the context pad and Change icon stay on the page with many icons and a long name at ${width} px`, async ({
      page,
    }) => {
      const longName =
        "Regional-headquarters-procurement-department-representative-with-an-extraordinarily-long-name";
      await page.setViewportSize({ width, height });
      await openApp(page, await linkTo(storyWithIcons(25).replace('"Object7"', `"${longName}"`)));
      await element(page, "shape_ticket").click();
      const pad = page.locator(".djs-context-pad.open");
      const zoom = page.locator('[data-chrome="zoom"]');
      await expect(async () => {
        const [box, panel] = [(await pad.boundingBox())!, (await zoom.boundingBox())!];
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(box.y + box.height).toBeLessThanOrEqual(panel.y);
      }).toPass();
      await pad.locator('[data-action="replace"]').click();
      const name = page.locator(".djs-popup").getByText(longName);
      await name.scrollIntoViewIfNeeded();
      const box = (await name.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    });
  }

  test("the canvas has the dot grid, and its labels and the label editor are in Geist", async ({
    page,
  }) => {
    await openApp(page);
    await openExample(page);
    await expect(page.locator(".domain-storytelling").first()).toHaveCSS(
      "background-image",
      /radial-gradient/,
    );
    await expect(page.locator('[data-element-id="shape_seats"] .djs-label')).toHaveCSS(
      "font-family",
      /^"?Geist Variable/,
    );
    await element(page, "shape_seats").dblclick();
    await expect(page.locator(".djs-direct-editing-content")).toHaveCSS(
      "font-family",
      /^"?Geist Variable/,
    );
  });

  test("the glyphs of the palette and the context pad stay visible in forced colours", async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await openApp(page);
    await openExample(page);
    await element(page, "shape_seats").click();
    for (const glyph of [
      entry(page, "Lasso"),
      entry(page, "Person"),
      page.locator(".djs-context-pad.open [data-action='delete']"),
    ]) {
      const [ink, ground] = await glyph.evaluate((node) => [
        getComputedStyle(node, "::before").backgroundColor,
        getComputedStyle(node.closest(".djs-palette, .djs-context-pad")!).backgroundColor,
      ]);
      expect(ink).not.toBe(ground);
    }
  });

  // Both are egon-core's own, whose fixed look the interim stylesheet overrides (egon-core#501).
  test("the activity popup and the color picker, on the page's body, take the roles", async ({
    page,
  }) => {
    await openApp(page);
    await openExample(page);
    // The activity's hit area lies over its number and takes the click.
    await page
      .locator('[data-element-id="connection_asks"] .djs-labelNumber')
      .dblclick({ force: true });
    const popup = page.locator("[data-numbering-popup]");
    const cancel = popup.getByRole("button", { name: "Cancel" });
    await expect(popup).toHaveCSS("background-color", await roleAt(popup, "--cd-ui-flaeche-hoch"));
    await cancel.hover();
    await expect(cancel).toHaveCSS("border-top-color", await roleAt(popup, "--cd-ui-interaktion"));
    await popup.locator('input[name="label"]').focus();
    await expect(popup.locator('input[name="label"]')).toHaveCSS(
      "border-top-color",
      await roleAt(popup, "--cd-ui-interaktion"),
    );
    await cancel.click();

    await element(page, "shape_seats").click();
    await page.locator(".djs-context-pad.open [data-action='colorChange']").click();
    const picker = page.locator("body > .egon-color-picker-mount .egon-color-picker");
    const apply = picker.getByRole("button", { name: "Apply" });
    await expect(picker).toHaveCSS("font-family", /^"?Geist Variable/);
    await expect(picker).toHaveCSS("border-top-color", await roleAt(picker, "--cd-ui-linie"));
    await expect(apply).toHaveCSS("background-color", await roleAt(picker, "--cd-blau"));
  });

  test("an arrow key moves the selected actor, and one undo brings it back", async ({ page }) => {
    await openApp(page);
    await openExample(page);
    const actor = element(page, "shape_moviegoer");
    await actor.click();
    const before = (await actor.boundingBox())!;
    await page.keyboard.press("Shift+ArrowUp");
    await expect.poll(async () => (await actor.boundingBox())!.y).toBeLessThan(before.y - 5);
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(async () => (await actor.boundingBox())!.y).toBeCloseTo(before.y, 0);
  });
});
