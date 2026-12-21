import { TOOLTIP_DELAY_MS } from "../core/index.js";
import { type MenuEntryFacts, ShellProbes } from "./facts.js";
import { PaletteProbes } from "./palette-facts.js";
import { type ShapeFacts, DiagramProbes } from "./diagram-facts.js";
import type { OpenContext, ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import {
  CHROME_TARGET_SELECTORS,
  type ChromeTarget,
  type OverlayFacts,
  PageProbes,
  type TargetFacts,
} from "./page-tools.js";

export const POLL_MS = 50;

/** Room for the chrome tooltip's own fade after its 300ms hover delay. */
export const HOVER_MARGIN_MS = 200;

/** Room for a modeler that places, selects or re-renders a frame or two after Enter. */
export const CREATE_WAIT_MS = 1000;

/** A spot without chrome: the root's top-left corner lies outside every island (12px edge). */
export const PARK = { x: 1, y: 1 } as const;

/**
 * The page a case drives, around the page the consumer's e2e suite passes (`raw`, which the
 * harness's hooks take): the page's own keyboard and mouse, and the moves and probes of the kit.
 */
export class KitPage<P extends PageLike = PageLike> {
  private constructor(readonly raw: P) {}

  static of<P extends PageLike>(page: P): KitPage<P> {
    return new KitPage(page);
  }

  get keyboard(): PageLike["keyboard"] {
    return this.raw.keyboard;
  }

  get mouse(): PageLike["mouse"] {
    return this.raw.mouse;
  }

  evaluate<R, Arg>(pageFunction: (arg: Arg) => R | Promise<R>, arg: Arg): Promise<R> {
    return this.raw.evaluate(pageFunction, arg);
  }

  setViewportSize(size: { width: number; height: number }): Promise<void> {
    return this.raw.setViewportSize(size);
  }

  waitForTimeout(timeout: number): Promise<void> {
    return this.raw.waitForTimeout(timeout);
  }

  /**
   * Opens the harness. In the web host the system's mode and contrast come first, through
   * `page.emulateMedia` where the page has it (API.md, `./testing`): the page's head script reads
   * them before the first paint.
   */
  async open(harness: ShellConformanceHarness<P>, context: OpenContext): Promise<void> {
    const page = this.raw;
    if (harness.host === "web" && page.emulateMedia) {
      await page.emulateMedia({
        colorScheme: context.requested.theme,
        contrast: context.requested.kontrast === "hoch" ? "more" : "no-preference",
      });
    }
    await harness.open(page, context);
  }

  /** Runs `pageFunction` in the page after making sure the helpers are installed. */
  async inPage<Arg, Result>(
    pageFunction: (arg: Arg) => Result | Promise<Result>,
    arg: Arg,
  ): Promise<Result> {
    await this.raw.evaluate(PageProbes.installPageTools, null);
    return this.raw.evaluate(pageFunction, arg);
  }

  /** Two frames plus every finite running animation (pop-ins, slide-ins), capped at 2s. */
  settle(): Promise<void> {
    return this.inPage(PageProbes.settleInPage, null);
  }

  findTarget(root: string, target: ChromeTarget): Promise<TargetFacts | null> {
    return this.inPage(PageProbes.targetProbe, { root, selector: CHROME_TARGET_SELECTORS[target] });
  }

  focusTarget(root: string, target: ChromeTarget): Promise<string | null> {
    return this.inPage(PageProbes.focusProbe, { root, selector: CHROME_TARGET_SELECTORS[target] });
  }

  findOverlay(root: string, role: "menu" | "tooltip"): Promise<OverlayFacts | null> {
    return this.inPage(PageProbes.overlayProbe, { root, role });
  }

  /** Reads until `done` holds or `timeoutMs` passed; the last value either way. */
  async pollUntil<T>(
    read: () => Promise<T>,
    done: (value: T) => boolean,
    timeoutMs: number,
  ): Promise<T> {
    let value = await read();
    for (let waited = 0; !done(value) && waited < timeoutMs; waited += POLL_MS) {
      await this.raw.waitForTimeout(POLL_MS);
      value = await read();
    }
    return value;
  }

  /** Whether `documentState` turns away from `before` within `timeoutMs`. */
  async documentChangedFrom(
    documentState: (page: P) => Promise<string>,
    before: string,
    timeoutMs: number,
  ): Promise<boolean> {
    const current = await this.pollUntil(
      () => documentState(this.raw),
      (value) => value !== before,
      timeoutMs,
    );
    return current !== before;
  }

  /** Hovers `target` long enough for its chrome tooltip; the hovered control, `null` when there is none. */
  async hover(root: string, target: ChromeTarget): Promise<TargetFacts | null> {
    const anchor = await this.findTarget(root, target);
    if (!anchor) return null;
    await this.raw.mouse.move(PARK.x, PARK.y);
    await this.raw.mouse.move(anchor.client.x, anchor.client.y);
    await this.raw.waitForTimeout(TOOLTIP_DELAY_MS + HOVER_MARGIN_MS);
    await this.settle();
    return anchor;
  }

  async openMenuByClick(root: string): Promise<boolean> {
    const trigger = await this.findTarget(root, "menu");
    if (!trigger) return false;
    await this.raw.mouse.click(trigger.client.x, trigger.client.y);
    await this.settle();
    return true;
  }

  async closeByEscape(): Promise<void> {
    await this.raw.keyboard.press("Escape");
    await this.settle();
  }

  /** The open menu's entries, opened by a click and closed again by Escape. */
  async menuEntries(root: string): Promise<MenuEntryFacts[]> {
    if (!(await this.openMenuByClick(root))) return [];
    const entries = (await this.inPage(ShellProbes.menuEntriesProbe, { root })) ?? [];
    await this.closeByEscape();
    return entries;
  }

  /** The visible shapes on the canvas. */
  shapes(root: string): Promise<ShapeFacts[]> {
    return this.inPage(DiagramProbes.shapesProbe, { root });
  }

  /** Moves the palette's roving focus by keyboard to `action`; `false` when it cannot get there. */
  async focusPaletteEntry(root: string, action: string): Promise<boolean> {
    const before = await this.inPage(PaletteProbes.paletteFocusProbe, { root });
    if (!before || !before.entries.includes(action)) return false;
    if (!(await this.focusTarget(root, "palette-tab-stop"))) return false;
    await this.raw.keyboard.press("Home");
    for (let step = 0; step <= before.entries.length; step++) {
      if ((await this.inPage(PaletteProbes.paletteFocusProbe, { root }))?.active === action)
        return true;
      await this.raw.keyboard.press("ArrowRight");
    }
    return false;
  }

  /** Enter on `entry`; the shapes once a new one appeared or `CREATE_WAIT_MS` passed. */
  async enterOnEntry(
    root: string,
    entry: string,
    before: readonly ShapeFacts[],
  ): Promise<ShapeFacts[] | undefined> {
    if (!(await this.focusPaletteEntry(root, entry))) return undefined;
    await this.raw.keyboard.press("Enter");
    await this.settle();
    const known = new Set(before.map((shape) => shape.id));
    return this.pollUntil(
      () => this.shapes(root),
      (after) => after.some((shape) => !known.has(shape.id)),
      CREATE_WAIT_MS,
    );
  }
}
