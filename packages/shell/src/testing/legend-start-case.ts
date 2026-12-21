import { SHELL, type Size } from "../core/index.js";
import { LegendStart, KeptDocument } from "./checks.js";
import { DEFAULT_ROOT } from "./geometry.js";
import { measureChrome } from "./measured-chrome.js";
import type { ShellConformanceCase, ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import { PageProbes } from "./page-tools.js";
import { LIGHT } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";

import { HarnessHooks } from "./harness-hooks.js";
import { KitPage } from "./kit-page.js";

/**
 * Guide §5.10 since 0.5 (product decision of 2026-10-24): without a stored state the legend starts
 * closed in every container: a phone, 390 × 844, one pixel wider than 440px, where 0.4 opened it,
 * and the wide desktop size.
 */
const LEGEND_START_SIZES: readonly Size[] = [
  { width: 390, height: 844 },
  { width: SHELL.veryNarrow + 1, height: 900 },
  { width: 1280, height: 900 },
];

/**
 * `open` loads the modeler as on a first visit, without a stored legend state, so the shell's
 * default decides: closed at every size. A stored `legend.open` is outside the case, because
 * `open` has no way to pass one. The kit's page tools go in before each `open`: if they survive it,
 * the page kept its document and the shell its earlier start state, which is the harness's fault,
 * not the shell's.
 */
export const legendStartCase: ShellConformanceCase = {
  name: "legendStart",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    HarnessHooks.of(harness).assertConsistent("legendStart", ["legend"]);
    if (harness.absent?.includes("legend")) return undefined;
    if (!harness.show?.legend) {
      return new CaseOutcome("legendStart", harness.host).finish(
        [],
        [
          {
            hook: "legend",
            reason: "show.legend is undefined: the legend's start state was not verified",
          },
        ],
      );
    }
    const root = harness.root ?? DEFAULT_ROOT;
    const problems: string[] = [];
    for (const size of LEGEND_START_SIZES) {
      await page.evaluate(PageProbes.installPageTools, null);
      await page.open(harness, { size, requested: LIGHT });
      const kept = new KeptDocument({
        size,
        kept: (await page.evaluate(PageProbes.pageToolsKeptProbe, null)) === true,
      }).problems();
      if (kept.length > 0) throw new CaseOutcome("legendStart", harness.host).error(kept);
      await page.settle();
      const measurement = await measureChrome(page, root);
      const shown = measurement.open.legend || Boolean(measurement.islands.legend);
      problems.push(
        ...new LegendStart({ container: measurement.container, open: shown }).problems(),
      );
    }
    return new CaseOutcome("legendStart", harness.host).finish(problems, []);
  },
};
