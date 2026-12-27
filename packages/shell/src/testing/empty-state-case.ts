import { LIGHT, PARK } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";
import { DEFAULT_ROOT } from "./geometry.js";
import { measureChrome } from "./measured-chrome.js";
import type { ShellConformanceCase, ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import { PageProbes } from "./page-tools.js";
import { WebProbes } from "./web-facts.js";
import { StartScreenChecks } from "./empty-state-checks.js";
import { HarnessHooks } from "./harness-hooks.js";
import { KitPage } from "./kit-page.js";
import { WebCasePage } from "./web-case-page.js";

/** Tab presses on the start screen: the card's two buttons, the legal links and the way out. */
const START_SCREEN_TABS = 10;

export const emptyStateCase: ShellConformanceCase = {
  name: "emptyState",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    HarnessHooks.of(harness).assertConsistent("emptyState", ["emptyState"]);
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    const show = harness.show?.emptyState;
    if (harness.host !== "web") {
      await page.open(harness, { size, requested: LIGHT });
      if (show) await show(page.raw);
      await page.settle();
      const facts = await new WebCasePage(page, root).startScreen();
      const problems: string[] = [];
      if (facts?.card?.visible || facts?.shown) {
        problems.push(
          `empty-state: a start screen in the ${harness.host} host; it shows the empty-file hint instead (guide §13.5)`,
        );
      }
      return new CaseOutcome("emptyState", harness.host).finish(problems, []);
    }
    if (!show) {
      return HarnessHooks.of(harness).unfed("emptyState")
        ? WebCasePage.skipFor("emptyState", "the start screen")
        : undefined;
    }

    await page.open(harness, { size, requested: LIGHT });
    await page.settle();
    const lang = await page.inPage(PageProbes.documentLangProbe, null);
    // The start screen hides the menu, so Open… is read before it shows.
    const fileOpen = (await page.menuEntries(root)).find(
      (entry) => entry.group === "file" && entry.menuId === "open",
    );
    await show(page.raw);
    await page.settle();
    // The link's underline is read at rest: hover and focus may add one of their own.
    await page.mouse.move(PARK.x, PARK.y);
    await page.inPage(WebProbes.blurProbe, null);
    await page.settle();
    const container = (await measureChrome(page, root)).container;
    const facts = await new WebCasePage(page, root).startScreen();
    if (!facts)
      return new CaseOutcome("emptyState", harness.host).finish(
        [`no element matches "${root}"`],
        [],
      );
    const problems = [
      ...StartScreenChecks.of(facts).problems(container, lang),
      ...StartScreenChecks.of(facts).openProblems(fileOpen, lang),
    ];

    await page.inPage(WebProbes.blurProbe, null);
    const stops: Array<{ owner: string; description: string }> = [];
    for (let press = 0; press < START_SCREEN_TABS; press++) {
      await page.keyboard.press("Tab");
      stops.push(await page.inPage(WebProbes.focusOwnerProbe, { root }));
    }
    problems.push(...StartScreenChecks.emptyStateTabProblems(stops));

    await page.inPage(WebProbes.blurProbe, null);
    // Control+0 too: a low-vision user resets a stored page zoom with it (WCAG 1.4.4).
    for (const key of ["Control+Equal", "Control+Minus", "Control+Digit0", "Shift+Digit1"]) {
      await page.inPage(PageProbes.clearKeysProbe, null);
      const before = (await page.inPage(PageProbes.afterPressProbe, { root })).zoom;
      await page.keyboard.press(key);
      const after = await page.inPage(PageProbes.afterPressProbe, { root });
      problems.push(
        ...StartScreenChecks.emptyStateKeyProblems(key, before, after.zoom, after.keys),
      );
    }

    const showToast = harness.show?.toast;
    if (showToast)
      problems.push(...(await new WebCasePage(page, root).toastFocusOnStartScreen(showToast)));

    const start = facts.buttons[0];
    if (start) {
      await page.mouse.click(start.client.x, start.client.y);
      await page.settle();
      const after = await page.pollUntil(
        () => new WebCasePage(page, root).startScreen(),
        (state) => state === null || !state.shown,
        1000,
      );
      if (after)
        problems.push(
          ...StartScreenChecks.of(after).afterStartProblems(
            await page.inPage(WebProbes.focusOwnerProbe, { root }),
          ),
        );
    }
    return new CaseOutcome("emptyState", harness.host).finish(problems, []);
  },
};
