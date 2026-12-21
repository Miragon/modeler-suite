import { INVALID_STATUS_DELAY_MS, TOOLTIP_DELAY_MS } from "../core/index.js";
import { Leftovers } from "./checks.js";
import { KeyPress } from "./key-press.js";
import { DEFAULT_ROOT } from "./geometry.js";
import type { ShellConformanceCase, ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import { PageProbes } from "./page-tools.js";
import { HOVER_MARGIN_MS, LIGHT, PARK } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";

import { KitPage } from "./kit-page.js";

export const cleanupCase: ShellConformanceCase = {
  name: "cleanup",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    if (!harness.destroy) {
      return {
        skipped: [
          {
            hook: "destroy",
            reason: "harness.destroy is undefined: the cleanup after destroy was not verified",
          },
        ],
      };
    }
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    await page.open(harness, { size, requested: LIGHT });
    await page.settle();
    const armed = await page.inPage(PageProbes.armCleanupProbe, { root });
    if (!armed)
      throw new CaseOutcome("cleanup", harness.host).error([
        `no element matches the shell root selector "${root}"`,
      ]);
    const problems: string[] = [];

    // A hover leaves the tooltip timer pending, so a timer that outlives destroy shows up below.
    const zoomIn = await page.findTarget(root, "zoom-in");
    if (zoomIn) {
      await page.mouse.move(PARK.x, PARK.y);
      await page.mouse.move(zoomIn.client.x, zoomIn.client.y);
    }
    try {
      await harness.destroy(page.raw);
    } catch (error) {
      problems.push(`destroy threw: ${error instanceof Error ? error.message : String(error)}`);
    }
    await page.waitForTimeout(
      Math.max(INVALID_STATUS_DELAY_MS, TOOLTIP_DELAY_MS) + HOVER_MARGIN_MS,
    );
    await page.mouse.move(PARK.x, PARK.y);
    await page.setViewportSize({ width: size.width - 40, height: size.height - 40 });
    await page.settle();

    await page.inPage(PageProbes.injectProbe, { root, kind: "focus-target" });
    await page.inPage(PageProbes.clearKeysProbe, null);
    for (const key of ["Control+Equal", "Control+Minus", "Control+Digit0", "Shift+Digit1"]) {
      await page.keyboard.press(key);
      const { keys } = await page.inPage(PageProbes.afterPressProbe, { root });
      const problem = new KeyPress(key).afterDestroyProblem(keys);
      if (problem) problems.push(problem);
    }
    await page.inPage(PageProbes.removeInjectedProbe, null);
    problems.push(
      ...new Leftovers(await page.inPage(PageProbes.leftoverProbe, null)).problems(harness.host),
    );
    return new CaseOutcome("cleanup", harness.host).finish(problems, []);
  },
};
