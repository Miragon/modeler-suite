import { SHELL, TOOLTIP_DELAY_MS, legalLineHeight } from "../core/index.js";
import {
  type FocusHandBackStep,
  type PaletteShortcutFacts,
  type TabStop,
  TabSequence,
  PaletteShortcuts,
  MenuKeyPresses,
  MenuState,
  MenuEntries,
  LockedShape,
} from "./checks.js";
import { type AriaFacts, type MenuFacts, ShellProbes } from "./facts.js";
import { PaletteProbes } from "./palette-facts.js";
import { type ShapeFacts, DiagramProbes } from "./diagram-facts.js";
import { type ChromeMeasurement } from "./geometry.js";
import { ChromeContainer, type TooltipRow } from "./chrome-container.js";
import { CHROME_TARGET_SELECTORS, type ChromeTarget, PageProbes } from "./page-tools.js";
import { HOVER_MARGIN_MS, PARK, SHOWN_ISLANDS } from "./case-tools.js";

import { type KitPage } from "./kit-page.js";

/** How far the read-only case drags a shape (guide §13.5: no move). */
const LOCKED_DRAG_PX = 40;

const ZOOM_LIMIT_MAX = 400;
const ZOOM_LIMIT_MIN = 20;

/**
 * The reads and steps the shell's cases share on one page and the shell root in it.
 */
export class ShellCasePage {
  readonly #page: KitPage;
  readonly #root: string;

  constructor(page: KitPage, root: string) {
    this.#page = page;
    this.#root = root;
  }

  /** The visible islands of an ARIA snapshot that a harness may declare absent. */
  static visibleIslands(facts: AriaFacts): Set<string> {
    const islands = new Set<string>();
    for (const island of SHOWN_ISLANDS) if (facts[island]?.visible) islands.add(island);
    return islands;
  }

  /** Dropdown and tooltips of one measured state (guide §5.4, §5.6). */
  async popupGeometry(measurement: ChromeMeasurement): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const problems: string[] = [];
    if (!(await page.openMenuByClick(root)))
      return ["dropdown: no visible menu trigger to open it"];
    const dropdown = await page.findOverlay(root, "menu");
    if (!dropdown) problems.push('dropdown: no visible role="menu" after clicking the trigger');
    else problems.push(...ChromeContainer.of(measurement.container).dropdownProblems(dropdown.box));
    await page.closeByEscape();

    const rows: Array<[ChromeTarget, TooltipRow]> = [
      ["menu", "top"],
      ["palette-entry", measurement.paletteRow === "second-row" ? "second-row" : "top"],
      ["zoom-in", "bottom"],
    ];
    for (const [target, row] of rows) {
      const anchor = await page.hover(root, target);
      if (!anchor) {
        problems.push(`tooltip: no visible ${target} to hover`);
        continue;
      }
      const tooltip = await page.findOverlay(root, "tooltip");
      if (!tooltip) {
        problems.push(
          `tooltip: none visible ${TOOLTIP_DELAY_MS + HOVER_MARGIN_MS}ms after hovering ${target}`,
        );
        continue;
      }
      if (tooltip.count > 1) problems.push(`tooltip: ${tooltip.count} tooltips visible at once`);
      if (anchor.label && !tooltip.text.startsWith(anchor.label)) {
        problems.push(`tooltip: hovering ${target} ("${anchor.label}") shows "${tooltip.text}"`);
      }
      // The web app's raised zoom row stands above the legal line (`data-zoom-row="raised"`).
      const legalHeight = legalLineHeight(measurement.islands.legal?.height);
      const bottomRow = measurement.open.zoomRaised
        ? SHELL.edge + legalHeight + SHELL.gap
        : SHELL.edge;
      problems.push(
        ...ChromeContainer.of(measurement.container)
          .tooltipProblems(tooltip.box, anchor.box, row, bottomRow)
          .map((problem) => `${problem} (on ${target})`),
      );
    }
    await page.mouse.move(PARK.x, PARK.y);
    return problems;
  }

  /** The pill's list in the web app (and an embedded one that opens it), measured after a click (guide §5.10). */
  async withProblemsListOpen(check: () => Promise<unknown>): Promise<void> {
    const page = this.#page;
    const root = this.#root;
    const pill = await page.findTarget(root, "pill");
    if (!pill) return;
    await page.mouse.click(pill.client.x, pill.client.y);
    await page.settle();
    await check();
    await page.closeByEscape();
  }

  async #menuState(): Promise<MenuFacts> {
    const page = this.#page;
    const root = this.#root;
    const facts = await page.inPage(ShellProbes.menuProbe, { root });
    if (!facts) throw new Error(`@miragon/modeler-shell conformance: no element matches "${root}"`);
    return facts;
  }

  /** Keyboard model of the menu (guide §5.4): Enter/↓ open on the first entry, ↑ on the last, wrap, Escape. */
  async menuKeyboardProblems(): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const problems: string[] = [];
    const openWith = async (
      key: string,
      focus: "first" | "last",
    ): Promise<MenuFacts | undefined> => {
      if (!(await page.focusTarget(root, "menu"))) {
        problems.push("menu: the trigger cannot take focus");
        return undefined;
      }
      await page.keyboard.press(key);
      await page.settle();
      const opened = await this.#menuState();
      problems.push(
        ...new MenuState(opened)
          .openProblems(focus)
          .map((problem) => `${key} on the trigger: ${problem}`),
      );
      return opened;
    };
    const close = async (key: string) => {
      await page.closeByEscape();
      problems.push(
        ...new MenuState(await this.#menuState())
          .closedProblems(true)
          .map((problem) => `${key}, then Escape: ${problem}`),
      );
    };

    const opened = await openWith("Enter", "first");
    if (opened && opened.items.length > 1) {
      const moves: Array<[string, (count: number) => number]> = [
        ["ArrowUp", (count) => count - 1],
        ["ArrowDown", () => 0],
        ["End", (count) => count - 1],
        ["Home", () => 0],
      ];
      await page.inPage(PageProbes.clearKeysProbe, null);
      for (const [key, target] of moves) {
        await page.keyboard.press(key);
        const moved = await this.#menuState();
        const expected = target(moved.items.length);
        if (moved.active !== expected) {
          problems.push(
            `menu: ${key} moves the focus to entry ${moved.active + 1}, expected entry ${expected + 1} of ${moved.items.length}`,
          );
        }
      }
      const { documentKeys } = await page.inPage(PageProbes.afterPressProbe, { root });
      problems.push(
        ...new MenuKeyPresses(moves.map(([key]) => key)).reachedDocumentProblems(documentKeys),
      );
    }
    if (opened) await close("Enter");
    if (await openWith("ArrowDown", "first")) await close("ArrowDown");
    if (await openWith("ArrowUp", "last")) await close("ArrowUp");
    return problems;
  }

  /** Roving tabindex of the palette toolbar (guide §5.5): ← → Home End. */
  async paletteKeyboardProblems(): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const before = await page.inPage(PaletteProbes.paletteFocusProbe, { root });
    if (!before || before.entries.length < 2) return [];
    if (!(await page.focusTarget(root, "palette-tab-stop"))) {
      return ['palette: no entry with tabindex="0" takes the focus'];
    }
    const problems: string[] = [];
    const start = before.entries.indexOf(before.tabStops[0] ?? "");
    const step = start < before.entries.length - 1 ? 1 : -1;
    const moves: Array<[string, number]> = [
      [step === 1 ? "ArrowRight" : "ArrowLeft", start + step],
      ["End", before.entries.length - 1],
      ["Home", 0],
    ];
    for (const [key, index] of moves) {
      await page.keyboard.press(key);
      const after = await page.inPage(PaletteProbes.paletteFocusProbe, { root });
      const expected = before.entries[index];
      if (!after || after.active !== expected) {
        problems.push(
          `palette: ${key} focuses "${after?.active ?? "nothing"}", expected "${expected}"`,
        );
      } else if (after.tabStops.length !== 1 || after.tabStops[0] !== expected) {
        problems.push(
          `palette: after ${key} tabindex="0" is on ${after.tabStops.join(", ") || "no entry"}, expected "${expected}"`,
        );
      }
    }
    return problems;
  }

  /** Every palette entry by keyboard: a shortcut its tooltip shows is named in `aria-keyshortcuts`. */
  async paletteShortcutWalk(): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const before = await page.inPage(PaletteProbes.paletteFocusProbe, { root });
    if (!before || before.entries.length === 0) return [];
    if (!(await page.focusTarget(root, "palette-tab-stop"))) return [];
    if (before.entries.length > 1) await page.keyboard.press("End");
    await page.keyboard.press("Home");
    const seen: PaletteShortcutFacts[] = [];
    for (let index = 0; index < before.entries.length; index++) {
      const facts = await page.inPage(PaletteProbes.paletteShortcutProbe, { root });
      if (facts) seen.push(facts);
      await page.keyboard.press("ArrowRight");
    }
    return new PaletteShortcuts(seen).problems();
  }

  /** Tab from the menu trigger: the primary action (web app), the palette's one stop, then the canvas (guide §5.14). */
  async tabSequenceFromMenu(primary: boolean): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    if (!(await page.focusTarget(root, "menu"))) return [];
    const stops: TabStop[] = [];
    for (let step = 0; step < 3; step++) {
      await page.keyboard.press("Tab");
      const stop = await page.inPage(ShellProbes.activeStopProbe, { root });
      stops.push({ description: stop.description, kind: stop.kind as TabStop["kind"] });
    }
    return new TabSequence(stops).problems(primary);
  }

  /** `aria-disabled` at 400 % and 20 % (guide §5.8), reached by clicking the buttons. */
  async zoomLimitProblems(): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const problems: string[] = [];
    const limits: Array<["in" | "out", ChromeTarget, number, number, "in" | "out"]> = [
      ["in", "zoom-in", ZOOM_LIMIT_MAX, 12, "out"],
      ["out", "zoom-out", ZOOM_LIMIT_MIN, 16, "in"],
    ];
    for (const [button, target, limit, maxClicks, other] of limits) {
      const control = await page.findTarget(root, target);
      if (!control) continue;
      let buttons = await page.inPage(ShellProbes.zoomButtonsProbe, { root });
      for (
        let click = 0;
        click < maxClicks && buttons[button]?.attributes["aria-disabled"] !== "true";
        click++
      ) {
        await page.mouse.click(control.client.x, control.client.y);
        await page.settle();
        buttons = await page.inPage(ShellProbes.zoomButtonsProbe, { root });
      }
      const { zoom } = await page.inPage(PageProbes.afterPressProbe, { root });
      const reached = buttons[button];
      if (reached?.attributes["aria-disabled"] !== "true") {
        problems.push(
          `zoom: [data-zoom="${button}"] is not aria-disabled after ${maxClicks} clicks (readout ${zoom ?? "?"}%)`,
        );
      } else {
        if (zoom !== limit) {
          problems.push(
            `zoom: [data-zoom="${button}"] is disabled at ${zoom ?? "?"}%, expected at ${limit}%`,
          );
        }
        if (reached.disabled)
          problems.push(`zoom: [data-zoom="${button}"] is natively disabled at the limit`);
      }
      if (buttons[other]?.attributes["aria-disabled"] === "true") {
        problems.push(`zoom: [data-zoom="${other}"] is aria-disabled at ${zoom ?? "?"}%`);
      }
      if (buttons.actual?.attributes["aria-disabled"] === "true") {
        problems.push("zoom: the readout is disabled at a limit");
      }
    }
    await page.mouse.move(PARK.x, PARK.y);
    return problems;
  }

  /**
   * The first File or Model action of the menu that opens no dialog: a pointer click hands the focus
   * to the canvas, Enter returns it to the trigger (guide §5.4 with the exception of
   * Miragon/corporate-identity#36). `undefined` when the menu has none.
   */
  async menuActionSteps(): Promise<{ steps: FocusHandBackStep[]; problems: string[] } | undefined> {
    const page = this.#page;
    const root = this.#root;
    const entry = (await page.menuEntries(root)).find(MenuEntries.isCanvasAction);
    if (!entry?.menuId) return undefined;
    const control = `menu entry "${entry.name}"`;
    const item = `[role="menu"] [data-menu-id="${entry.menuId}"]`;
    const trigger = CHROME_TARGET_SELECTORS.menu;
    const steps: FocusHandBackStep[] = [];
    const problems: string[] = [];
    const point = (await page.openMenuByClick(root))
      ? await page.inPage(PageProbes.menuItemProbe, { root, menuId: entry.menuId })
      : null;
    if (point) {
      await page.mouse.click(point.x, point.y);
      await page.settle();
      steps.push({
        control,
        by: "pointer",
        focus: await page.inPage(ShellProbes.focusPlaceProbe, { root, selector: trigger }),
        menuEntry: true,
      });
    } else {
      problems.push(`focus: no visible ${control} to click in the opened menu`);
    }
    if (await page.findOverlay(root, "menu")) await page.closeByEscape();
    if (
      (await page.openMenuByClick(root)) &&
      (await page.inPage(PageProbes.focusProbe, { root, selector: item }))
    ) {
      await page.keyboard.press("Enter");
      await page.settle();
      steps.push({
        control,
        by: "Enter",
        focus: await page.inPage(ShellProbes.focusPlaceProbe, { root, selector: trigger }),
        menuEntry: true,
      });
    } else {
      problems.push(`focus: ${control} cannot take the focus in the opened menu`);
    }
    if (await page.findOverlay(root, "menu")) await page.closeByEscape();
    return { steps, problems };
  }

  /**
   * The web app's primary action, when it shows one: a pointer click hands the focus to the canvas,
   * Enter and Space leave it on the button (guide §5.7). It gets the focus by script first, so a click
   * that keeps it shows as "stays on the control" in every engine. Its handler is the modeler's own,
   * so the kit runs it last: a toast it raises changes nothing the other steps measure.
   */
  async primaryActionSteps(): Promise<{ steps: FocusHandBackStep[]; problems: string[] }> {
    const page = this.#page;
    const root = this.#root;
    const primary = await page.findTarget(root, "primary");
    if (!primary) return { steps: [], problems: [] };
    const control = `the primary action "${primary.label}"`;
    const selector = CHROME_TARGET_SELECTORS.primary;
    const steps: FocusHandBackStep[] = [];
    const problems: string[] = [];
    const focusAfter = () => page.inPage(ShellProbes.focusPlaceProbe, { root, selector });
    if (await page.focusTarget(root, "primary")) {
      await page.mouse.click(primary.client.x, primary.client.y);
      await page.settle();
      steps.push({ control, by: "pointer", focus: await focusAfter(), primaryAction: true });
    } else {
      problems.push(`focus: ${control} is not visible or cannot take the focus`);
    }
    for (const key of ["Enter", "Space"] as const) {
      if (!(await page.focusTarget(root, "primary"))) break;
      await page.keyboard.press(key);
      await page.settle();
      steps.push({ control, by: key, focus: await focusAfter(), primaryAction: true });
    }
    return { steps, problems };
  }

  /** A shape whose centre a pointer reaches (no chrome above it), found again by its id. */
  async reachableShape(id?: string): Promise<ShapeFacts | undefined> {
    const page = this.#page;
    const root = this.#root;
    const all = await page.shapes(root);
    return id === undefined ? all.find((shape) => shape.hit) : all.find((shape) => shape.id === id);
  }

  /** Guide §13.5, "Was der Schreibschutz sperrt", on one shape: select, drag, double-click, delete. */
  async lockedShapeChecks(shape: ShapeFacts): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    await page.mouse.click(shape.client.x, shape.client.y);
    await page.settle();
    const selected = await page.inPage(DiagramProbes.canvasStateProbe, { root });

    const before = (await this.reachableShape(shape.id)) ?? shape;
    await page.mouse.move(before.client.x, before.client.y);
    await page.mouse.down();
    for (let step = 1; step <= 4; step++) {
      await page.mouse.move(before.client.x + (LOCKED_DRAG_PX * step) / 4, before.client.y);
    }
    await page.mouse.up();
    await page.settle();
    const dragged = await this.reachableShape(shape.id);

    const target = dragged ?? before;
    await page.mouse.dblclick(target.client.x, target.client.y);
    await page.settle();
    const { textFields } = await page.inPage(DiagramProbes.canvasStateProbe, { root });
    await page.closeByEscape();

    const kept = { Delete: true, Backspace: true };
    for (const key of ["Delete", "Backspace"] as const) {
      const current = await this.reachableShape(shape.id);
      if (!current) break;
      // a key that deletes the selection must not miss it; a click on a selected shape deselects it
      if (!current.selected) await page.mouse.click(current.client.x, current.client.y);
      await page.focusTarget(root, "canvas");
      await page.keyboard.press(key);
      await page.settle();
      kept[key] = (await this.reachableShape(shape.id)) !== undefined;
    }
    await page.mouse.move(PARK.x, PARK.y);
    return new LockedShape({
      contextPadEntries: selected.contextPadEntries,
      dragged: { before, after: dragged },
      textFields,
      kept,
    }).problems();
  }
}
