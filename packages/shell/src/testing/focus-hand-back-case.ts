import { type FocusHandBackStep, FocusHandBack, PaletteEntries } from "./checks.js";
import { ShellProbes } from "./facts.js";
import { PaletteProbes } from "./palette-facts.js";
import { DEFAULT_ROOT } from "./geometry.js";
import type { ShellConformanceCase, ShellConformanceHarness, ShellSkip } from "./harness.js";
import type { PageLike } from "./page.js";
import { CHROME_TARGET_SELECTORS, type ChromeTarget, PageProbes } from "./page-tools.js";
import { LIGHT, PARK } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";

import { KitPage } from "./kit-page.js";
import { ShellCasePage } from "./case-page.js";

/** The zoom panel's controls, clicked in this order by the focusHandBack case. */
const ZOOM_CONTROLS: ReadonlyArray<readonly [ChromeTarget, string]> = [
  ["zoom-in", "zoom in"],
  ["zoom-out", "zoom out"],
  ["zoom-actual", "the zoom readout"],
  ["zoom-fit", "fit"],
];

/**
 * Guide §5.8: a pointer click on each zoom control, on a palette tool, on a File or Model action
 * without a dialog and, in the web host, on the primary action leaves the focus on the canvas
 * `<svg>`; Enter and Space on zoom in and on the primary action leave it on the button, Enter on the
 * menu entry returns it to the trigger (§5.4). Each zoom control gets the focus by script first, so
 * a click that keeps it shows as "stays on the control" in every engine.
 */
export const focusHandBackCase: ShellConformanceCase = {
  name: "focusHandBack",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    await page.open(harness, { size, requested: LIGHT });
    await page.settle();
    const problems: string[] = [];
    const steps: FocusHandBackStep[] = [];
    const focusAfter = (selector: string) =>
      page.inPage(ShellProbes.focusPlaceProbe, { root, selector });

    for (const [target, control] of ZOOM_CONTROLS) {
      const button = await page.findTarget(root, target);
      if (!button || !(await page.focusTarget(root, target))) {
        problems.push(`focus: no visible ${control} button that takes the focus`);
        continue;
      }
      await page.mouse.click(button.client.x, button.client.y);
      await page.settle();
      steps.push({
        control,
        by: "pointer",
        focus: await focusAfter(CHROME_TARGET_SELECTORS[target]),
      });
    }

    const tools = (await page.inPage(PaletteProbes.paletteEntriesProbe, { root })).filter(
      (entry) => PaletteEntries.isTool(entry) && !entry.disabled,
    );
    const tool = tools.find((entry) => entry.action === "lasso-tool") ?? tools[0];
    if (tool) {
      const selector = `[data-chrome="palette"] [data-action="${tool.action}"]`;
      await page.inPage(PageProbes.focusProbe, { root, selector });
      await page.mouse.click(tool.client.x, tool.client.y);
      await page.settle();
      steps.push({
        control: `palette tool "${tool.action}"`,
        by: "pointer",
        focus: await focusAfter(selector),
      });
      await page.closeByEscape();
    }

    for (const key of ["Enter", "Space"] as const) {
      if (!(await page.focusTarget(root, "zoom-in"))) break;
      await page.keyboard.press(key);
      await page.settle();
      steps.push({
        control: "zoom in",
        by: key,
        focus: await focusAfter(CHROME_TARGET_SELECTORS["zoom-in"]),
      });
    }

    const skipped: ShellSkip[] = [];
    const menuAction = await new ShellCasePage(page, root).menuActionSteps();
    if (menuAction) {
      steps.push(...menuAction.steps);
      problems.push(...menuAction.problems);
    } else if (!harness.absent?.includes("canvasMenuAction")) {
      skipped.push({
        hook: "open",
        reason:
          'the menu has no File or Model action without a dialog: the focus after a click on a menu entry was not verified (absent: ["canvasMenuAction"] for a modeler without one)',
      });
    }
    if (harness.host === "web") {
      const primary = await new ShellCasePage(page, root).primaryActionSteps();
      steps.push(...primary.steps);
      problems.push(...primary.problems);
    }
    await page.mouse.move(PARK.x, PARK.y);
    problems.push(...new FocusHandBack(steps).problems());
    return new CaseOutcome("focusHandBack", harness.host).finish(problems, skipped);
  },
};
