import type { ChromeKey } from "../core/index.js";
import type { DialogFocusFacts, ShellDialogFacts } from "./dialog-facts.js";
import type { BorderSideFacts, SystemColorFacts } from "./media-facts.js";

/*
 * The judgements of the `shortcutsDialog` case (guide §5.4, §5.6, §8, §5.14), unit-tested in Node.
 */

/** What the zoom panel's tooltip of `key` shows, which the dialog's View row repeats. */
export interface ChromeTooltip {
  key: ChromeKey;
  label: string;
  shortcut: string;
}

/** The order of guide §5.8's key table, the order of the View group's chrome rows. */
export const CHROME_ROW_ORDER: readonly ChromeKey[] = ["zoomIn", "zoomOut", "zoomToActual", "fit"];

const SIDES = ["top", "right", "bottom", "left"] as const;

/** Guide §8 sizes a dialog at most `100% - 32px`: 16px of backdrop on each side. */
const BAND = 16;

/**
 * The shortcuts dialog as it is open: its look, its table and its view row.
 */
export class OpenDialog {
  readonly #dialog: NonNullable<ShellDialogFacts["dialog"]>;

  constructor(dialog: NonNullable<ShellDialogFacts["dialog"]>) {
    this.#dialog = dialog;
  }

  static #within(actual: number, expected: number, tolerance = 1) {
    return Math.abs(actual - expected) <= tolerance;
  }

  static #transparent(color: string) {
    return color === "transparent" || /^rgba\([^)]*,\s*0\)$/.test(color) || /\/\s*0\)$/.test(color);
  }

  static #sideText(side: BorderSideFacts): string {
    return `${side.width}px ${side.style} ${side.color}`;
  }

  /**
   * Guide §5.1 and §8: centred over the part of its container that shows while it fits there with
   * 16px around it, else in the window, the top layer's own centre.
   */
  centreProblems(at: string): string[] {
    const dialog = this.#dialog;
    const { box, shown, viewport } = dialog;
    const fits =
      shown !== null &&
      shown.right - shown.left + 1 >= box.width + 2 * BAND &&
      shown.bottom - shown.top + 1 >= box.height + 2 * BAND;
    const target = fits
      ? shown
      : { left: 0, top: 0, right: viewport.width, bottom: viewport.height };
    const expected = { x: (target.left + target.right) / 2, y: (target.top + target.bottom) / 2 };
    const actual = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    if (OpenDialog.#within(actual.x, expected.x) && OpenDialog.#within(actual.y, expected.y))
      return [];
    const place = fits
      ? "the part of the shell root that shows, which has room for it with 16px around it"
      : "the window, the part of the shell root that shows having no room for it with 16px around it";
    return [
      `${at}: centred at ${actual.x}, ${actual.y}, expected the centre of ${place} (${expected.x}, ${expected.y}) (guide §5.1, §8)`,
    ];
  }

  /** Guide §8: the dialog itself, its panel, header, Close and backdrop, in normal or high contrast. */
  lookProblems(highContrast: boolean): string[] {
    const at = `shortcuts dialog (${this.#dialog.description})`;
    return [
      ...this.#panelProblems(at, highContrast),
      ...this.#sizeProblems(at),
      ...this.#backdropProblems(at),
      ...this.#closeProblems(at),
    ];
  }

  /** The panel: modal, named, its title, fill, border, radius and shadow (guide §8). */
  #panelProblems(at: string, highContrast: boolean): string[] {
    const dialog = this.#dialog;
    const problems: string[] = [];
    const { roles } = dialog;
    if (!dialog.modal) {
      problems.push(
        `${at}: not modal; it opens with showModal(), in the top layer above every island, with the page behind it inert (guide §5.13, §8)`,
      );
    }
    if (!dialog.name || dialog.name.text === "") {
      problems.push(`${at}: aria-labelledby names no title, so the dialog has no accessible name`);
    }
    if (dialog.title && (dialog.title.fontSize !== "21px" || dialog.title.fontWeight !== "600")) {
      problems.push(
        `${at}: the title is ${dialog.title.fontSize}/${dialog.title.fontWeight}, expected 21px/600 (guide §8, h3)`,
      );
    }
    if (dialog.background !== roles.flaecheHoch) {
      problems.push(
        `${at}: the panel is ${dialog.background}, expected --cd-ui-flaeche-hoch (${roles.flaecheHoch}) (guide §8)`,
      );
    }
    const borderColor = highContrast ? roles.kontur : roles.linie;
    const borderRole = highContrast ? "--cd-ui-kontur" : "--cd-ui-linie";
    const wrongSides = SIDES.filter((name) => {
      const side = dialog.border[name];
      return side.width !== 1 || side.style !== "solid" || side.color !== borderColor;
    });
    if (wrongSides.length > 0) {
      problems.push(
        `${at}: the ${wrongSides.join(", ")} border is ${OpenDialog.#sideText(dialog.border[wrongSides[0]!])}, expected 1px solid ${borderRole} (${borderColor}) (guide §8${highContrast ? ", §6 high contrast" : ""})`,
      );
    }
    if (dialog.radius !== roles.radiusMd) {
      problems.push(`${at}: radius ${dialog.radius}, expected --cd-radius-md (${roles.radiusMd})`);
    }
    const shadow = highContrast ? "none" : roles.shadow3;
    if (dialog.boxShadow !== shadow) {
      problems.push(
        highContrast
          ? `${at}: shadow ${dialog.boxShadow} in high contrast, expected none (guide §6)`
          : `${at}: shadow ${dialog.boxShadow}, expected --cd-shadow-3 (${roles.shadow3}) (guide §8)`,
      );
    }
    return problems;
  }

  /** The panel's width and height in the shell root and the window, and its centre (guide §5.1, §8). */
  #sizeProblems(at: string): string[] {
    const dialog = this.#dialog;
    const problems: string[] = [];
    const { container, box, viewport } = dialog;
    const width = Math.min(560, container.width - 2 * BAND, viewport.width - 2 * BAND);
    if (!OpenDialog.#within(box.width, width)) {
      problems.push(
        `${at}: ${box.width}px wide in a ${container.width}px wide shell root and a ${viewport.width}px wide window, expected ${width}px: min(560px, 100% - 32px) of the modeler's container, and never more than 100% - 32px of the window (guide §5.1, §8)`,
      );
    }
    const maxHeight = Math.min(container.height, viewport.height) - 2 * BAND;
    if (box.height > maxHeight + 1) {
      problems.push(
        `${at}: ${box.height}px high in a ${container.height}px high shell root and a ${viewport.height}px high window, expected at most ${maxHeight}px: 100% - 32px of the modeler's container and of the window, the body scrolling (guide §5.1, §8)`,
      );
    }
    problems.push(...this.centreProblems(at));
    return problems;
  }

  /** The backdrop and the paddings of header and body (guide §8). */
  #backdropProblems(at: string): string[] {
    const dialog = this.#dialog;
    const problems: string[] = [];
    const { roles } = dialog;
    if (dialog.backdrop.background !== roles.backdrop) {
      problems.push(
        `${at}: the backdrop is ${dialog.backdrop.background}, expected --cd-ui-backdrop (${roles.backdrop}) (guide §8)`,
      );
    }
    if (
      !/grayscale\(1\)/.test(dialog.backdrop.filter) ||
      !/blur\(3px\)/.test(dialog.backdrop.filter)
    ) {
      problems.push(
        `${at}: the backdrop filters "${dialog.backdrop.filter}", expected blur(3px) grayscale(1) in both modes, so nothing under it turns navy (guide §8)`,
      );
    }
    if (dialog.headerPadding !== "16px 16px 8px 24px") {
      problems.push(
        `${at}: the header's padding is ${dialog.headerPadding ?? "missing"}, expected 16px 16px 8px 24px (guide §8)`,
      );
    }
    if (dialog.bodyPadding !== "8px 24px 24px") {
      problems.push(
        `${at}: the body's padding is ${dialog.bodyPadding ?? "missing"}, expected 8px 24px 24px (guide §8)`,
      );
    }
    return problems;
  }

  /** The Close button in the header: named, 32px, a 16px icon, a ghost at rest (guide §8). */
  #closeProblems(at: string): string[] {
    const { close } = this.#dialog;
    if (!close) return [`${at}: no Close button in the header (guide §8)`];
    const problems: string[] = [];
    if (close.name === "") problems.push(`${at}: Close has no accessible name ("Close")`);
    if (!OpenDialog.#within(close.width, 32) || !OpenDialog.#within(close.height, 32)) {
      problems.push(
        `${at}: Close is ${close.width} × ${close.height}, expected 32 × 32 (guide §8)`,
      );
    }
    if (
      !close.icon ||
      !OpenDialog.#within(close.icon.width, 16) ||
      !OpenDialog.#within(close.icon.height, 16)
    ) {
      problems.push(`${at}: Close shows no 16px icon (Lucide x, guide §8, §5.14)`);
    }
    if (!OpenDialog.#transparent(close.background)) {
      problems.push(`${at}: Close is filled ${close.background} at rest, expected a ghost button`);
    }
    return problems;
  }

  /** Guide §5.4 and §5.6: one labelled table per group, the keys as the chrome tooltip's chips. */
  tableProblems(): string[] {
    const dialog = this.#dialog;
    const problems: string[] = [];
    if (dialog.groups.length === 0) {
      problems.push("shortcuts dialog: no table of shortcuts (guide §5.4: one table per group)");
    }
    for (const group of dialog.groups) {
      const at = `shortcuts dialog, group "${group.heading}"`;
      if (group.heading === "") problems.push("shortcuts dialog: a group without a heading");
      if (!group.labelled) problems.push(`${at}: the table is not labelled by the group's heading`);
      if (group.rows.length === 0) problems.push(`${at}: an empty table`);
      for (const row of group.rows) {
        if (row.action === "" || !row.rowHeader) {
          problems.push(`${at}: the row "${row.action}" has no <th scope="row"> naming its action`);
        }
        if (row.keys.length === 0)
          problems.push(`${at}: the row "${row.action}" shows no key chip`);
      }
    }
    const { roles } = dialog;
    const chipProblem = dialog.chips
      .map((chip) => {
        const found: string[] = [];
        if (!/^"?Geist Mono/.test(chip.fontFamily)) found.push(`font ${chip.fontFamily}`);
        if (chip.fontSize !== "13px" || chip.fontWeight !== "400") {
          found.push(`${chip.fontSize}/${chip.fontWeight}`);
        }
        if (chip.color !== roles.textLeise) found.push(`text ${chip.color}`);
        if (chip.background !== roles.grund) found.push(`fill ${chip.background}`);
        if (
          chip.border.width !== 1 ||
          chip.border.style !== "solid" ||
          chip.border.color !== roles.linie
        ) {
          found.push(`border ${OpenDialog.#sideText(chip.border)}`);
        }
        if (chip.radius !== roles.radiusSm) found.push(`radius ${chip.radius}`);
        if (chip.padding !== "1px 6px") found.push(`padding ${chip.padding}`);
        if (chip.boxShadow !== "none") found.push(`shadow ${chip.boxShadow}`);
        return found.length > 0 ? `the chip "${chip.text}" has ${found.join(", ")}` : undefined;
      })
      .find((problem) => problem !== undefined);
    if (chipProblem) {
      problems.push(
        `shortcuts dialog: ${chipProblem}; a chip is the tooltip's: Geist Mono 13px/400, --cd-ui-text-leise (${roles.textLeise}) on --cd-ui-grund (${roles.grund}), 1px --cd-ui-linie, --cd-radius-sm, padding 1px 6px, no shadow (guide §5.6)`,
      );
    }
    return problems;
  }

  /**
   * Guide §5.4 and §5.8: the View group holds the chrome's zoom and fit keys first, in the order of
   * §5.8's key table and as their tooltips name and chip them, each once in the whole dialog.
   */
  viewRowProblems(tooltips: readonly ChromeTooltip[]): string[] {
    const dialog = this.#dialog;
    const problems: string[] = [];
    const view = dialog.groups.find((group) => group.rows.some((row) => row.chromeKey !== null));
    if (!view) {
      return [
        "shortcuts dialog: no group holds the chrome's zoom and fit keys; the shell fills the View group with them (guide §5.4)",
      ];
    }
    const chromeRows = dialog.groups.flatMap((group) =>
      group.rows.filter((row) => row.chromeKey !== null).map((row) => ({ group, row })),
    );
    const keys = chromeRows.map(({ row }) => row.chromeKey);
    if (
      keys.join() !== CHROME_ROW_ORDER.join() ||
      chromeRows.some(({ group }) => group !== view) ||
      view.rows.slice(0, CHROME_ROW_ORDER.length).some((row) => row.chromeKey === null)
    ) {
      problems.push(
        `shortcuts dialog: the chrome's rows are ${keys.join(", ")}, expected ${CHROME_ROW_ORDER.join(", ")} at the top of the View group "${view.heading}"`,
      );
    }
    for (const tooltip of tooltips) {
      const row = view.rows.find((candidate) => candidate.chromeKey === tooltip.key);
      if (!row) continue;
      if (row.action !== tooltip.label || row.keys.join(" ") !== tooltip.shortcut) {
        problems.push(
          `shortcuts dialog: the View row of ${tooltip.key} says "${row.action}" with ${row.keys.map((key) => `"${key}"`).join(", ")}, but its tooltip says "${tooltip.label}" with "${tooltip.shortcut}" (guide §5.4, §5.6)`,
        );
      }
    }
    const chromeActions = new Set(chromeRows.map(({ row }) => row.action));
    for (const group of dialog.groups) {
      for (const row of group.rows) {
        if (row.chromeKey === null && chromeActions.has(row.action)) {
          problems.push(
            `shortcuts dialog: "${row.action}" shows twice, as the chrome's row and as a row of group "${group.heading}"`,
          );
        }
      }
    }
    return problems;
  }
}

/**
 * What the shell's shortcuts dialog shows, judged as a whole.
 */
export class ShortcutsDialogCheck {
  readonly #facts: ShellDialogFacts;

  constructor(facts: ShellDialogFacts) {
    this.#facts = facts;
  }

  /** The dialog as shown right after `shortcutsDialog.show`, with the focus inside it. */
  problems(options: { tooltips: readonly ChromeTooltip[]; highContrast: boolean }): string[] {
    const facts = this.#facts;
    if (facts.open === 0 || !facts.dialog) {
      return [
        "shortcuts dialog: shortcutsDialog.show opened no dialog.cd-shell-dialog (shell.showShortcutsDialog)",
      ];
    }
    const problems: string[] = [];
    if (facts.open > 1) problems.push(`shortcuts dialog: ${facts.open} dialogs open, expected one`);
    if (!facts.focus.inDialog) {
      problems.push(
        `shortcuts dialog: after it opened the focus is on ${facts.focus.description}, outside the dialog (guide §8)`,
      );
    }
    problems.push(...new OpenDialog(facts.dialog).lookProblems(options.highContrast));
    if (!options.highContrast) {
      problems.push(
        ...new OpenDialog(facts.dialog).tableProblems(),
        ...new OpenDialog(facts.dialog).viewRowProblems(options.tooltips),
      );
    }
    return problems;
  }

  /** Guide §5.3 and §5.14: under forced colours the panel keeps its border, in CanvasText. */
  forcedColorsProblems(system: SystemColorFacts): string[] {
    const facts = this.#facts;
    const { dialog } = facts;
    if (!dialog) return ["forced colours: shortcutsDialog.show opened no dialog.cd-shell-dialog"];
    const wrong = SIDES.filter((name) => {
      const side = dialog.border[name];
      return (
        side.width < 1 ||
        ["none", "hidden"].includes(side.style) ||
        side.color !== system.canvasText
      );
    });
    if (wrong.length === 0) return [];
    return [
      `forced colours: the shortcuts dialog (${dialog.description}) has its ${wrong.join(", ")} border as ${ShortcutsDialogCheck.#sideText(dialog.border[wrong[0]!])}, expected CanvasText (${system.canvasText}) (guide §5.3, §5.14)`,
    ];
  }

  static #sideText(side: BorderSideFacts): string {
    return `${side.width}px ${side.style} ${side.color}`;
  }
}

/**
 * Where the focus is while the shortcuts dialog is open and after it closed.
 */
export class DialogFocus {
  readonly #facts: DialogFocusFacts;

  constructor(facts: DialogFocusFacts) {
    this.#facts = facts;
  }

  /** Guide §8: Tab and Shift+Tab never take the focus out of the open dialog. */
  trapProblems(step: string): string[] {
    const facts = this.#facts;
    if (!facts.open) return [`shortcuts dialog: ${step} closed the dialog`];
    if (facts.inDialog) return [];
    return [
      `shortcuts dialog: after ${step} the focus is on ${facts.description}, outside the dialog; a modal dialog keeps it (guide §8, §12)`,
    ];
  }

  /** Guide §8 and §5.14: the keyboard focus inside shows a solid ring in --cd-ui-fokus, 2px or 3px in high contrast. */
  ringProblems(fokus: string, highContrast: boolean): string[] {
    const facts = this.#facts;
    const width = highContrast ? 3 : 2;
    const { outline } = facts;
    if (outline.style === "solid" && outline.width === width && outline.color === fokus) return [];
    return [
      `shortcuts dialog: the focus ring of ${facts.description} is ${outline.style} ${outline.width}px in ${outline.color}, expected solid ${width}px in --cd-ui-fokus (${fokus}) (guide §8${highContrast ? ", 3px in high contrast" : ""})`,
    ];
  }

  /** Guide §8 and §12: Escape, Close and the backdrop close it, and the focus goes back where it was. */
  closedProblems(how: string): string[] {
    const facts = this.#facts;
    if (facts.open) return [`shortcuts dialog: ${how} does not close it (guide §8)`];
    if (facts.onMenuTrigger) return [];
    return [
      `shortcuts dialog: after ${how} the focus is on ${facts.description}, expected back on the menu trigger, which had it before (guide §8, §12)`,
    ];
  }
}
