import type { Appearance, ShortcutGroup } from "../core/index.js";
import { LIGHT, PARK } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";
import {
  CHROME_ROW_ORDER,
  type ChromeTooltip,
  ShortcutsDialogCheck,
  DialogFocus,
} from "./dialog-checks.js";
import { DialogProbes, type ShellDialogFacts } from "./dialog-facts.js";
import { DEFAULT_ROOT } from "./geometry.js";
import type {
  ShellCaseOutcome,
  ShellConformanceCase,
  ShellConformanceHarness,
  ShellSkip,
  ShortcutsDialogHooks,
} from "./harness.js";
import { ForcedColorsCheck } from "./media-checks.js";
import { MediaProbes } from "./media-facts.js";
import type { PageLike } from "./page.js";
import { type ChromeTarget, PageProbes } from "./page-tools.js";
import { KitPage } from "./kit-page.js";

/** Room for the dialog to show after the hook resolved (a page that opens it a frame later). */
const DIALOG_WAIT_MS = 500;

/** The kit's groups for a page that cannot hand the hook the modeler's own. */
const SHORTCUTS_FIXTURE: readonly ShortcutGroup[] = [
  { title: "View", rows: [{ action: "Move the canvas", keys: ["⌘←", "⌘→", "⌘↑", "⌘↓"] }] },
  {
    title: "Edit",
    rows: [
      { action: "Undo", keys: ["⌘Z"] },
      { action: "Redo", keys: ["⌘⇧Z"] },
      { action: "Delete", keys: ["Del", "Backspace"] },
    ],
  },
  {
    title: "Tools",
    rows: [
      { action: "Lasso", keys: ["L"] },
      { action: "Hand", keys: ["H"] },
    ],
  },
];

const HIGH_CONTRAST: Appearance = { theme: "light", kontrast: "hoch" };

const ZOOM_TARGETS: Readonly<Record<(typeof CHROME_ROW_ORDER)[number], ChromeTarget>> = {
  zoomIn: "zoom-in",
  zoomOut: "zoom-out",
  zoomToActual: "zoom-actual",
  fit: "zoom-fit",
};

interface Scope {
  root: string;
  wholeDocument: boolean;
}

/**
 * Opens `shell.showShortcutsDialog` through the harness's hook from the menu trigger and checks
 * guide §5.1, §5.4, §5.6, §5.8, §8 and §12: a modal `<dialog>` in the top layer, named by its
 * 21px/600 title, never larger than the window minus 32px, centred over the part of its container
 * that shows while it fits there with 16px around it and else in the window, the panel, backdrop (`grayscale(1)`), header, body and Close
 * of §8, one labelled table per group with the tooltip's chips, the chrome's zoom and fit keys
 * first in the View group as their tooltips show them and nowhere twice; the focus inside on open,
 * kept there by Tab and Shift+Tab, its ring in `--cd-ui-fokus`; the zoom keys blocked; Escape,
 * Close and a click on the backdrop close it and return the focus to the menu trigger. Then the
 * same dialog in high contrast (no shadow, `--cd-ui-kontur`, a 3px ring) and under forced colours
 * (CanvasText border, Highlight ring).
 */
class ShortcutsDialogCase implements ShellConformanceCase {
  readonly name = "shortcutsDialog";

  async run<P extends PageLike>(
    rawPage: P,
    harness: ShellConformanceHarness<P>,
  ): Promise<ShellCaseOutcome | void> {
    const page = KitPage.of(rawPage);
    const hooks = harness.shortcutsDialog;
    if (!hooks) {
      return {
        skipped: [
          {
            hook: "shortcutsDialog",
            reason:
              "harness.shortcutsDialog is undefined: the shell's dialog and its keyboard shortcuts were not verified",
          },
        ],
      };
    }
    const root = harness.root ?? DEFAULT_ROOT;
    const scope: Scope = { root, wholeDocument: harness.host !== "embedded" };
    const size = new CaseSizes(harness.sizes).first();
    const problems: string[] = [];
    const skipped: ShellSkip[] = [];

    await page.open(harness, { size, requested: LIGHT });
    await page.settle();
    await page.mouse.move(PARK.x, PARK.y);
    const tooltips = await ShortcutsDialogCase.chromeTooltips(page, root);
    if (tooltips.length < CHROME_ROW_ORDER.length) {
      problems.push(
        `shortcuts dialog: only ${tooltips.length} of the zoom panel's four tooltips showed on hover, so not every View row was compared with its tooltip`,
      );
    }

    const shown = await ShortcutsDialogCase.showFromTrigger(page, hooks, scope);
    problems.push(...new ShortcutsDialogCheck(shown).problems({ tooltips, highContrast: false }));
    if (shown.dialog) {
      problems.push(...(await ShortcutsDialogCase.#lightWalk(page, hooks, scope, shown.dialog)));
    }

    await page.open(harness, { size, requested: HIGH_CONTRAST });
    if (harness.host === "embedded") {
      await page.inPage(PageProbes.hostPageModeProbe, { theme: "light", kontrast: "hoch" });
    }
    await page.settle();
    const contrast = await ShortcutsDialogCase.showFromTrigger(page, hooks, scope);
    problems.push(
      ...new ShortcutsDialogCheck(contrast)
        .problems({ tooltips, highContrast: true })
        .map((problem) => `[high contrast] ${problem}`),
    );
    if (contrast.dialog) {
      await page.keyboard.press("Tab");
      problems.push(
        ...new DialogFocus(await ShortcutsDialogCase.focusFacts(page, scope))
          .ringProblems(contrast.dialog.roles.fokus, true)
          .map((problem) => `[high contrast] ${problem}`),
      );
      await page.keyboard.press("Escape");
    }

    const emulateMedia = page.raw.emulateMedia?.bind(page.raw);
    if (!emulateMedia) {
      skipped.push({
        hook: "open",
        reason:
          "page.emulateMedia is undefined: the shortcuts dialog under forced colours was not verified",
      });
    } else {
      await emulateMedia({ forcedColors: "active" });
      try {
        await page.open(harness, { size, requested: LIGHT });
        await page.settle();
        const forced = await ShortcutsDialogCase.showFromTrigger(page, hooks, scope);
        const system = (await page.inPage(MediaProbes.forcedColorsProbe, { root }))?.system;
        if (system) {
          problems.push(...new ShortcutsDialogCheck(forced).forcedColorsProblems(system));
          if (forced.dialog) {
            await page.keyboard.press("Tab");
            await page.settle();
            problems.push(
              ...new ForcedColorsCheck(system).focusRingProblems(
                await page.inPage(MediaProbes.focusRingProbe, { root }),
                "Tab in the shortcuts dialog",
              ),
            );
            await page.keyboard.press("Escape");
          }
        }
      } finally {
        await emulateMedia({ forcedColors: null });
      }
    }
    return new CaseOutcome("shortcutsDialog", harness.host).finish(problems, skipped);
  }

  /** In the light mode: the focus trap, its ring, the zoom keys and the three ways to close it. */
  static async #lightWalk<P extends PageLike>(
    page: KitPage<P>,
    hooks: NonNullable<ShellConformanceHarness<P>["shortcutsDialog"]>,
    scope: Scope,
    dialog: NonNullable<ShellDialogFacts["dialog"]>,
  ): Promise<string[]> {
    const problems: string[] = [];
    const { roles, tabStops } = dialog;
    problems.push(...(await ShortcutsDialogCase.trapWalk(page, scope, tabStops)));
    problems.push(
      ...new DialogFocus(await ShortcutsDialogCase.focusFacts(page, scope)).ringProblems(
        roles.fokus,
        false,
      ),
    );
    problems.push(...(await ShortcutsDialogCase.zoomKeyProblems(page, scope.root)));
    await page.keyboard.press("Escape");
    problems.push(
      ...new DialogFocus(await ShortcutsDialogCase.focusFacts(page, scope)).closedProblems(
        "Escape",
      ),
    );

    const again = await ShortcutsDialogCase.showFromTrigger(page, hooks, scope);
    if (again.dialog?.close) {
      await page.mouse.click(again.dialog.close.client.x, again.dialog.close.client.y);
      problems.push(
        ...new DialogFocus(await ShortcutsDialogCase.focusFacts(page, scope)).closedProblems(
          "a click on Close",
        ),
      );
    }

    const third = await ShortcutsDialogCase.showFromTrigger(page, hooks, scope);
    if (third.dialog) {
      const { box } = third.dialog;
      // Above the panel, in the backdrop's band of at least 16px around it (guide §8).
      await page.mouse.click(box.left + box.width / 2, Math.max(2, box.top / 2));
      problems.push(
        ...new DialogFocus(await ShortcutsDialogCase.focusFacts(page, scope)).closedProblems(
          "a click on the backdrop",
        ),
      );
    }
    return problems;
  }

  /** What the zoom panel's tooltips show, which the View rows repeat. */
  static async chromeTooltips(page: KitPage, root: string): Promise<ChromeTooltip[]> {
    const tooltips: ChromeTooltip[] = [];
    for (const key of CHROME_ROW_ORDER) {
      if (!(await page.hover(root, ZOOM_TARGETS[key]))) continue;
      const parts = await page.inPage(DialogProbes.tooltipPartsProbe, { root });
      if (parts) tooltips.push({ key, ...parts });
    }
    await page.mouse.move(PARK.x, PARK.y);
    return tooltips;
  }

  /** The menu trigger takes the focus, as the Help entry leaves it, then the hook shows the dialog. */
  static async showFromTrigger<P extends PageLike>(
    page: KitPage<P>,
    hooks: ShortcutsDialogHooks<P>,
    scope: Scope,
  ): Promise<ShellDialogFacts> {
    await page.focusTarget(scope.root, "menu");
    await hooks.show(page.raw, SHORTCUTS_FIXTURE);
    await page.settle();
    return page.pollUntil(
      () => page.inPage(DialogProbes.shellDialogProbe, scope),
      (facts) => facts.open > 0,
      DIALOG_WAIT_MS,
    );
  }

  static async focusFacts(page: KitPage, scope: Scope) {
    await page.settle();
    return page.inPage(DialogProbes.dialogFocusProbe, scope);
  }

  /** Tab and Shift+Tab, one more time each than the dialog has stops: the focus stays inside. */
  static async trapWalk(page: KitPage, scope: Scope, stops: number): Promise<string[]> {
    const problems: string[] = [];
    for (const key of ["Tab", "Shift+Tab"]) {
      for (let press = 1; press <= stops + 1; press++) {
        await page.keyboard.press(key);
        const found = new DialogFocus(
          await ShortcutsDialogCase.focusFacts(page, scope),
        ).trapProblems(`${key} × ${press}`);
        if (found.length > 0) {
          problems.push(...found);
          return problems;
        }
      }
    }
    return problems;
  }

  /** Guide §5.8: the zoom keys do nothing while a modal dialog is open. */
  static async zoomKeyProblems(page: KitPage, root: string): Promise<string[]> {
    const before = (await page.inPage(PageProbes.afterPressProbe, { root })).zoom;
    await page.keyboard.press("Control+Equal");
    const after = (await page.inPage(PageProbes.afterPressProbe, { root })).zoom;
    if (before === after) return [];
    return [
      `shortcuts dialog: Control+Equal zoomed from ${before}% to ${after}% behind the open modal dialog; the zoom keys do not act while it shows (guide §5.8)`,
    ];
  }
}

export const shortcutsDialogCase: ShellConformanceCase = new ShortcutsDialogCase();
