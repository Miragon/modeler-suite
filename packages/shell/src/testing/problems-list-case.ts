import { LIGHT, PARK } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";
import { DEFAULT_ROOT } from "./geometry.js";
import { measureChrome } from "./measured-chrome.js";
import type { ShellConformanceCase, ShellConformanceHarness, ShellSkip } from "./harness.js";
import type { PageLike } from "./page.js";
import { PageProbes } from "./page-tools.js";
import { PopoverState } from "./popover-checks.js";
import { HarnessHooks } from "./harness-hooks.js";
import { KitPage } from "./kit-page.js";
import { WebCasePage } from "./web-case-page.js";

export const problemsListCase: ShellConformanceCase = {
  name: "problemsList",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    HarnessHooks.of(harness).assertConsistent("problemsList", ["problems"]);
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    const show = harness.show?.problems;
    if (!show)
      return HarnessHooks.of(harness).unfed("problems")
        ? WebCasePage.skipFor("problems", "the problems list")
        : undefined;
    await page.open(harness, { size, requested: LIGHT });
    await page.settle();
    await show(page.raw);
    await page.settle();
    const before = await new WebCasePage(page, root).popover();
    const problems: string[] = [];
    if (!before?.pill?.visible) {
      return new CaseOutcome("problemsList", harness.host).finish(
        ["problems: the pill is not visible after show.problems"],
        [],
      );
    }
    const opensList =
      harness.host === "web" || before.pill.attributes["aria-haspopup"] === "dialog";
    if (!opensList) {
      const after = await new WebCasePage(page, root).clickPill();
      if (after?.popover?.visible) {
        problems.push(
          `problems-popover: the ${harness.host} host shows a problems list; its pill opens the host's own view (guide §5.10)`,
        );
      }
      return new CaseOutcome("problemsList", harness.host).finish(problems, []);
    }
    const lang = await page.inPage(PageProbes.documentLangProbe, null);
    const container = (await measureChrome(page, root)).container;
    const opened = await new WebCasePage(page, root).clickPill();
    if (!opened)
      return new CaseOutcome("problemsList", harness.host).finish(
        ["problems: the pill cannot be clicked"],
        [],
      );
    problems.push(...new PopoverState(opened).openProblems(container, lang));

    await page.closeByEscape();
    const escaped = await new WebCasePage(page, root).popover();
    if (escaped) problems.push(...new PopoverState(escaped).closedProblems("Escape"));

    await new WebCasePage(page, root).clickPill();
    await page.mouse.click(PARK.x, PARK.y);
    await page.settle();
    const outside = await new WebCasePage(page, root).popover();
    if (outside) problems.push(...new PopoverState(outside).closedProblems("an outside click"));

    problems.push(...(await new WebCasePage(page, root).keyboardRows()));

    const skipped: ShellSkip[] = [];
    const reopened = await new WebCasePage(page, root).clickPill();
    const row = reopened?.rows.find((candidate) => candidate.button);
    if (row) {
      await page.mouse.click(row.client.x, row.client.y);
      await page.settle();
      const selected = await new WebCasePage(page, root).popover();
      if (selected)
        problems.push(...new PopoverState(selected).closedProblems("a row with an element"));
    } else {
      await page.closeByEscape();
      if ((reopened?.rows.length ?? 0) > 0 && !harness.absent?.includes("problemSelection")) {
        skipped.push({
          hook: "problems",
          reason:
            'show.problems gives no item with an elementId: a row that selects its element was not verified (absent: ["problemSelection"] for a modeler whose problems never point at an element)',
        });
      }
    }
    return new CaseOutcome("problemsList", harness.host).finish(problems, skipped);
  },
};
