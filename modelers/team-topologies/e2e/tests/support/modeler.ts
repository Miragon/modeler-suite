import { expect, type Locator, type Page } from "@playwright/test";
import { WebAppPage } from "@miragon/modeler-shell/testing";

/**
 * Shared gesture + assertion helpers for the webapp e2e specs. Kept deliberately
 * free of any `@miragon/team-topologies-*` import: the modeler's debug surface
 * (exposed on `window.__ttModeler` in apps/webapp/src/main.ts) is described here
 * only by the structural shape the specs call into, and read via a local cast.
 */

/** The subset of the exported document the specs assert against. */
export interface TtDoc {
  title: string;
  nodes: ReadonlyArray<{
    id: string;
    label: string;
    type: string;
    position: { x: number; y: number };
  }>;
  interactions: ReadonlyArray<{ id: string; mode: string; position: { x: number; y: number } }>;
  flows: ReadonlyArray<{ id: string; label?: string }>;
  annotations: ReadonlyArray<{
    id: string;
    text: string;
    position: { x: number; y: number };
    attachedTo?: string;
  }>;
}

/** Palette entry ids (`data-action`) as registered by TtPaletteProvider. */
export type PaletteAction =
  | "team.stream-aligned"
  | "team.enabling"
  | "team.complicated-subsystem"
  | "team.platform"
  | "mode.collaboration"
  | "mode.x-as-a-service"
  | "mode.facilitating"
  | "flow"
  | "annotation";

/** A point on the canvas, expressed as a fraction (0..1) of its bounding box. */
export interface CanvasFraction {
  x: number;
  y: number;
}

/** The canvas slot of the modeler shell, diagram-js's container. */
export const CANVAS = ".cd-shell-canvas";

/** The web app's page: its handle `window.__ttApp` (apps/webapp/src/main.ts), start screen and menu. */
export function webApp(page: Page): WebAppPage {
  return new WebAppPage(page, { appHandle: "__ttApp" });
}

/** Navigate to the app and wait until it has started. */
export async function gotoApp(page: Page, path = "/"): Promise<void> {
  await page.goto(path);
  await webApp(page).waitUntilReady();
}

/** Load the bundled example topology (stable ids) from the start screen. */
export async function loadExample(page: Page): Promise<void> {
  await webApp(page).startScreen().getByRole("button", { name: "Show example" }).click();
  await expect(page.locator(`${CANVAS} .djs-element`).first()).toBeVisible();
}

/** The toast that shows `text`. */
export function toast(page: Page, text: string): Locator {
  return page.locator(".cd-shell-toast").filter({ hasText: text });
}

/** Read the current document from the modeler debug surface. */
export function exportDocument(page: Page): Promise<TtDoc> {
  return page.evaluate(() =>
    (
      window as unknown as { __ttModeler: { exportDocument(): TtDoc } }
    ).__ttModeler.exportDocument(),
  );
}

/** Total number of modelled elements (teams + interactions + flows + annotations). */
export async function elementCount(page: Page): Promise<number> {
  const doc = await exportDocument(page);
  return doc.nodes.length + doc.interactions.length + doc.flows.length + doc.annotations.length;
}

/** Ids of the currently selected canvas elements. */
export function selectedIds(page: Page): Promise<string[]> {
  return page
    .locator(`${CANVAS} .djs-element.selected`)
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-element-id") ?? "").sort(),
    );
}

/** Screen centre of a canvas element. */
export async function centreOf(page: Page, elementId: string): Promise<{ x: number; y: number }> {
  const box = (await page.locator(`[data-element-id="${elementId}"]`).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Drag with the primary button in small steps, so diagram-js registers a drag gesture. */
export async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

/** Export the current document, feed it back through import, and re-export. */
export function roundTripDocument(page: Page): Promise<TtDoc> {
  return page.evaluate(() => {
    const modeler = (
      window as unknown as {
        __ttModeler: { exportDocument(): TtDoc; importDocument(doc: unknown): unknown };
      }
    ).__ttModeler;
    const exported = modeler.exportDocument();
    modeler.importDocument(exported);
    return modeler.exportDocument();
  });
}

/**
 * Create an element from the floating palette. diagram-js `Create` is a
 * cursor-follow gesture, not a single click: selecting the palette entry attaches
 * the new shape to the cursor, a `mousemove` positions it, and a click drops it.
 * The `steps` on the move emit the intermediate `mousemove` the tracker needs to
 * register a position before the drop.
 */
export async function createFromPalette(
  page: Page,
  action: PaletteAction,
  at: CanvasFraction,
): Promise<void> {
  const before = await elementCount(page);

  await page.locator(`.djs-palette [data-action="${action}"]`).click();

  const box = (await page.locator(CANVAS).boundingBox())!;
  const x = box.x + box.width * at.x;
  const y = box.y + box.height * at.y;
  await page.mouse.move(x, y, { steps: 4 });
  await page.mouse.click(x, y);

  await expect.poll(() => elementCount(page)).toBe(before + 1);
}

/** Double-click an element and commit a new label via the in-place editor. */
export async function renameElement(page: Page, elementId: string, label: string): Promise<void> {
  await page.locator(`[data-element-id="${elementId}"]`).dblclick();
  const editor = page.locator("textarea.tt-label-editor");
  await expect(editor).toBeVisible();
  await editor.fill(label);
  await page.keyboard.press("Enter");
  await expect(editor).toHaveCount(0);
}

/**
 * Select an element (if not already selected) and delete it via the keyboard
 * shortcut. Re-clicking an already-selected element toggles the selection *off*
 * in diagram-js — and a freshly created shape is selected — so we click to select
 * only when needed, then confirm the selection before pressing Delete.
 */
export async function deleteElement(page: Page, elementId: string): Promise<void> {
  const target = page.locator(`[data-element-id="${elementId}"]`);
  const alreadySelected = await target.evaluate((el) => el.classList.contains("selected"));
  if (!alreadySelected) await target.click();
  await expect(target).toHaveClass(/selected/);
  await page.keyboard.press("Delete");
}

/**
 * The exported SVG with transient interaction state removed: `hover`/`selected`
 * class tokens depend on where the pointer happens to rest, so stripping them
 * keeps the snapshot stable across runs and platforms while leaving every
 * geometry- and content-bearing attribute untouched.
 */
export async function exportStableSvg(page: Page): Promise<string> {
  const { svg } = await page.evaluate(() =>
    (window as unknown as { __ttModeler: { saveSVG(): { svg: string } } }).__ttModeler.saveSVG(),
  );
  return svg.replace(
    /class="([^"]*)"/g,
    (_match, tokens: string) =>
      `class="${tokens
        .split(/\s+/)
        .filter((token) => token && token !== "hover" && token !== "selected")
        .join(" ")}"`,
  );
}
