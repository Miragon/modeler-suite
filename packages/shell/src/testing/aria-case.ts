import { AbsentIslands } from "./checks.js";
import { type AriaFacts, ShellProbes } from "./facts.js";
import { DEFAULT_ROOT } from "./geometry.js";
import type { ShellConformanceCase, ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import { WebMenuEntries } from "./web-checks.js";
import { LIGHT, SHOWN_ISLANDS } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";

import { AriaChecks } from "./aria-checks.js";
import { HarnessHooks } from "./harness-hooks.js";
import { KitPage } from "./kit-page.js";
import { ShellCasePage } from "./case-page.js";

export const ariaCase: ShellConformanceCase = {
  name: "aria",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    HarnessHooks.of(harness).assertConsistent("aria", SHOWN_ISLANDS);
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    await page.open(harness, { size, requested: LIGHT });
    await page.settle();
    const facts = await page.inPage(ShellProbes.ariaProbe, { root });
    if (!facts)
      throw new CaseOutcome("aria", harness.host).error([
        `no element matches the shell root selector "${root}"`,
      ]);
    const problems = AriaChecks.of(facts).problems(harness.host);
    problems.push(
      ...new WebMenuEntries(await page.menuEntries(root)).groupProblems(
        harness.host,
        harness.themes,
      ),
    );
    problems.push(...(await new ShellCasePage(page, root).menuKeyboardProblems()));
    problems.push(...(await new ShellCasePage(page, root).paletteKeyboardProblems()));
    problems.push(...(await new ShellCasePage(page, root).paletteShortcutWalk()));
    problems.push(
      ...(await new ShellCasePage(page, root).tabSequenceFromMenu(
        harness.host === "web" && Boolean(facts.primary?.visible),
      )),
    );
    problems.push(...(await new ShellCasePage(page, root).zoomLimitProblems()));

    const shown = new Set<string>();
    for (const island of SHOWN_ISLANDS) {
      const show = harness.show?.[island];
      if (!show) continue;
      await show(page.raw);
      shown.add(island);
    }
    let final: AriaFacts = facts;
    if (shown.size > 0) {
      await page.settle();
      const withIslands = await page.inPage(ShellProbes.ariaProbe, { root });
      if (withIslands) {
        final = withIslands;
        problems.push(...AriaChecks.of(withIslands).optionalIslandProblems(shown));
        if (shown.has("problems"))
          problems.push(...AriaChecks.of(withIslands).pillPopupProblems(harness.host));
        const known = new Set(problems);
        problems.push(
          ...AriaChecks.of(withIslands)
            .problems(harness.host)
            .filter((problem) => !known.has(problem))
            .map((problem) => `with every island shown: ${problem}`),
        );
      }
    }
    problems.push(
      ...new AbsentIslands(harness.absent).problems(ShellCasePage.visibleIslands(final)),
    );
    return new CaseOutcome("aria", harness.host).finish(
      problems,
      HarnessHooks.of(harness).missing("the roles and names"),
    );
  },
};
