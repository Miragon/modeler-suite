import { ToastCasePage } from "./toast-case-page.js";
import { INVALID_STATUS_DELAY_MS, LEGAL_LINE_HEIGHT, TOOLTIP_DELAY_MS } from "../core/index.js";
import { HOVER_MARGIN_MS, PARK } from "./case-tools.js";
import { type AriaFacts, ShellProbes } from "./facts.js";
import { type ChromeMeasurement, WORK_CHROME } from "./geometry.js";
import { measureChrome, MeasuredChrome } from "./measured-chrome.js";
import type {
  DropFixture,
  ShellCaseOutcome,
  ShellConformanceHarness,
  ShellSkip,
  ToastFixture,
} from "./harness.js";
import type { PageLike } from "./page.js";
import { PageProbes } from "./page-tools.js";

import { PopoverKeySteps, type PopoverKeyStep } from "./popover-checks.js";
import { PrimaryActivation } from "./top-row-checks.js";
import {
  type EmptyStateFacts,
  type PopoverFacts,
  type TopRowFacts,
  WebProbes,
} from "./web-facts.js";
import { type DragSpec, type DropZoneFacts, DropProbes } from "./drop-facts.js";
import { ToastProbes } from "./toast-facts.js";
import { type KitPage } from "./kit-page.js";

/** The width steps of the web app's top and bottom rows, from wide to narrow (guide §5.15). */
export const WIDEST_STEP = 1280;
export const NARROWEST_STEP = 400;

const STEP_PX = 24;

/**
 * The reads and steps the web column's cases share on one page and the shell root in it.
 */
export class WebCasePage<P extends PageLike = PageLike> {
  readonly #page: KitPage<P>;
  readonly #root: string;

  constructor(page: KitPage<P>, root: string) {
    this.#page = page;
    this.#root = root;
  }

  static skipFor(hook: ShellSkip["hook"], what: string): ShellCaseOutcome {
    return {
      skipped: [
        {
          hook,
          reason: `${hook === "drop" ? "harness.drop" : `show.${hook}`} is undefined: ${what} not verified`,
        },
      ],
    };
  }

  async aria(): Promise<AriaFacts | null> {
    const page = this.#page;
    const root = this.#root;
    return page.inPage(ShellProbes.ariaProbe, { root });
  }

  // ---- webChrome ----
  /** Steps the page from wide to narrow; at every width the top row's decision and the bottom row. */
  async rowSamples(
    height: number,
  ): Promise<{ samples: TopRowFacts[]; measurements: ChromeMeasurement[] }> {
    const page = this.#page;
    const root = this.#root;
    const samples: TopRowFacts[] = [];
    const measurements: ChromeMeasurement[] = [];
    for (let width = WIDEST_STEP; width >= NARROWEST_STEP; width -= STEP_PX) {
      await page.setViewportSize({ width, height });
      await page.settle();
      const sample = await page.inPage(WebProbes.topRowProbe, { root });
      if (sample) samples.push(sample);
      measurements.push(await measureChrome(page, root));
    }
    return { samples, measurements };
  }

  /** Hovers the primary action at `width`; the visible chrome tooltip's text, `null` without one. */
  async primaryTooltipAt(width: number, height: number): Promise<string | null> {
    const page = this.#page;
    const root = this.#root;
    await page.setViewportSize({ width, height });
    await page.settle();
    const primary = await page.findTarget(root, "primary");
    if (!primary) return null;
    await page.mouse.move(PARK.x, PARK.y);
    await page.mouse.move(primary.client.x, primary.client.y);
    await page.waitForTimeout(TOOLTIP_DELAY_MS + HOVER_MARGIN_MS);
    await page.settle();
    const tooltip = await page.findOverlay(root, "tooltip");
    await page.mouse.move(PARK.x, PARK.y);
    return tooltip?.text ?? null;
  }

  /** A pointer click and Enter on the primary action, counted by a kit listener (guide §5.7). */
  async primaryActivation(): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const primary = await page.findTarget(root, "primary");
    if (!primary) return [];
    await page.inPage(WebProbes.countClicksProbe, { root, selector: '[data-chrome="primary"]' });
    await page.mouse.click(primary.client.x, primary.client.y);
    await page.settle();
    const pointer = await page.inPage(WebProbes.clicksProbe, null);
    if (!(await page.focusTarget(root, "primary"))) {
      await page.inPage(PageProbes.removeInjectedProbe, null);
      return ["primary: the primary action cannot take the focus"];
    }
    await page.keyboard.press("Enter");
    await page.settle();
    const enter = (await page.inPage(WebProbes.clicksProbe, null)) - pointer;
    await page.inPage(PageProbes.removeInjectedProbe, null);
    await page.mouse.move(PARK.x, PARK.y);
    return new PrimaryActivation({ pointer, enter }).problems();
  }

  /** Each File entry: a click closes the menu before its handler runs (guide §5.4). */
  async fileEntryProblems(): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const entries = (await page.menuEntries(root)).filter((entry) => entry.group === "file");
    const problems: string[] = [];
    for (const entry of entries) {
      if (!entry.menuId || !(await page.openMenuByClick(root))) continue;
      const item = await page.inPage(PageProbes.menuItemProbe, { root, menuId: entry.menuId });
      if (!item) {
        await page.closeByEscape();
        continue;
      }
      await page.mouse.click(item.x, item.y);
      await page.settle();
      const menu = await page.inPage(ShellProbes.menuProbe, { root });
      if (menu?.menu || menu?.expanded === "true") {
        problems.push(
          `menu: File entry "${entry.name}" leaves the menu open; an action closes it first (guide §5.4)`,
        );
        await page.closeByEscape();
      }
      // A handler that opens an in-page dialog gets it closed again before the next entry.
      if (entry.name.endsWith("…")) await page.closeByEscape();
    }
    return problems;
  }

  /** Guide §13.5: File entries stay usable on a read-only canvas. */
  async lockedFileProblems(harness: ShellConformanceHarness<P>): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const invalid = harness.show?.invalid;
    if (!invalid) return [];
    await invalid(page.raw);
    await page.waitForTimeout(INVALID_STATUS_DELAY_MS + HOVER_MARGIN_MS);
    return (await page.menuEntries(root))
      .filter((entry) => entry.group === "file" && entry.disabled)
      .map(
        (entry) =>
          `menu: File entry "${entry.name}" is aria-disabled on the read-only canvas (guide §13.5)`,
      );
  }

  /**
   * Guide §5.10 (design system 1.15.0): on a wrapped legal line everything stacked above it rises by
   * the line's height. Shows the pill and the legend where the harness can, then measures every
   * island at the current (narrowest) width.
   */
  async stackOnWrappedLine(harness: ShellConformanceHarness<P>): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const shown: string[] = [];
    for (const island of ["problems", "legend"] as const) {
      const show = harness.show?.[island];
      if (!show) continue;
      await show(page.raw);
      shown.push(island === "problems" ? "the pill" : "the legend");
    }
    await page.settle();
    const measurement = await measureChrome(page, root);
    const lines = Math.round(
      (measurement.islands.legal?.height ?? LEGAL_LINE_HEIGHT) / LEGAL_LINE_HEIGHT,
    );
    const state = [
      `${Math.round(measurement.container.width)}px wide`,
      `a legal line of ${lines}`,
      ...shown,
    ];
    return MeasuredChrome.of(measurement)
      .problems("web")
      .map((problem) => `[${state.join(", ")}] ${problem}`);
  }

  // ---- emptyState ----
  startScreen(): Promise<EmptyStateFacts | null> {
    const page = this.#page;
    const root = this.#root;
    return page.inPage(WebProbes.emptyStateProbe, { root, work: WORK_CHROME });
  }

  /**
   * Closing a toast that holds the focus on the start screen hands the focus to the card; the canvas
   * and the menu trigger behind it cannot take it, and <body> would lose the user's place.
   */
  async toastFocusOnStartScreen(
    show: (page: P, toast: ToastFixture) => Promise<void>,
  ): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const text = "Conformance: a toast on the start screen";
    await show(page.raw, { status: "danger", text });
    await page.settle();
    const closeName = (await new ToastCasePage(page, root).toasts())?.toasts
      .find((toast) => toast.text.includes(text))
      ?.buttons.at(-1)?.name;
    if (
      !closeName ||
      !(await page.inPage(ToastProbes.focusToastButtonProbe, { root, text, name: closeName }))
    )
      return [];
    await page.keyboard.press("Enter");
    await page.settle();
    const focus = await page.inPage(WebProbes.focusOwnerProbe, { root });
    return focus.owner === "empty-state"
      ? []
      : [
          `empty-state: closing a focused toast on the start screen leaves the focus on ${focus.description}; it goes to the card's "New diagram" (WCAG 2.4.3)`,
        ];
  }

  // ---- problemsList ----
  popover(): Promise<PopoverFacts | null> {
    const page = this.#page;
    const root = this.#root;
    return page.inPage(WebProbes.popoverProbe, { root });
  }

  async clickPill(): Promise<PopoverFacts | null> {
    const page = this.#page;
    const pill = (await this.popover())?.pill;
    if (!pill?.visible) return null;
    await page.mouse.click(pill.client.x, pill.client.y);
    await page.settle();
    return this.popover();
  }

  /**
   * Opens the list from the pill with Enter, then walks it with ArrowDown to the last row and jumps
   * back with Home and to the end with End; every step must land on its row, inside the list.
   */
  async keyboardRows(): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    if (!(await page.focusTarget(root, "pill")))
      return ["problems: the pill cannot take the focus"];
    await page.keyboard.press("Enter");
    await page.settle();
    const opened = await this.popover();
    const count = opened?.rows.length ?? 0;
    if (!opened?.popover?.visible || count === 0) {
      await page.closeByEscape();
      return opened?.popover?.visible
        ? []
        : ["problems-popover: Enter on the pill does not open the list"];
    }
    const steps: PopoverKeyStep[] = [
      { key: "Enter on the pill", expected: 0, focused: opened.focusedRow },
    ];
    for (let index = 1; index < count; index++) {
      await page.keyboard.press("ArrowDown");
      steps.push({
        key: "ArrowDown",
        expected: index,
        focused: (await this.popover())?.focusedRow ?? null,
      });
    }
    if (count > 1) {
      await page.keyboard.press("Home");
      steps.push({
        key: "Home",
        expected: 0,
        focused: (await this.popover())?.focusedRow ?? null,
      });
      await page.keyboard.press("End");
      steps.push({
        key: "End",
        expected: count - 1,
        focused: (await this.popover())?.focusedRow ?? null,
      });
    }
    await page.closeByEscape();
    return new PopoverKeySteps(steps).problems(count);
  }

  // ---- dropZone ----
  static drag(page: KitPage, spec: DragSpec): Promise<DropZoneFacts | null> {
    return page.inPage(DropProbes.dragProbe, spec);
  }

  /** A file the drop zone forbids as the second of two. */
  static secondFile(file: DropFixture): DropFixture {
    return { ...file, name: `second-${file.name}` };
  }
}
