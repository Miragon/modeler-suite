import { AbsentIslands } from "./checks.js";
import { DEFAULT_ROOT, type ChromeMeasurement } from "./geometry.js";
import { MeasuredChrome, measureChrome } from "./measured-chrome.js";
import type { ShellConformanceCase, ShellConformanceHarness, ToastFixture } from "./harness.js";
import type { PageLike } from "./page.js";
import { LIGHT, SHOWN_ISLANDS } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes, DEFAULT_SIZES } from "./case-sizes.js";

import { HarnessHooks } from "./harness-hooks.js";
import { KitPage } from "./kit-page.js";
import { ShellCasePage } from "./case-page.js";

/** Shown by the geometry case after "as opened"; its action keeps it on screen through every state. */
const GEOMETRY_TOAST: ToastFixture = {
  status: "info",
  text: "Conformance: the toast stack's geometry",
  actionLabel: "Undo",
};

export const geometryCase: ShellConformanceCase = {
  name: "geometry",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    HarnessHooks.of(harness).assertConsistent("geometry", [
      ...SHOWN_ISLANDS,
      "toast",
      "emptyState",
    ]);
    const root = harness.root ?? DEFAULT_ROOT;
    const problems: string[] = [];
    for (const size of harness.sizes ?? DEFAULT_SIZES) {
      const at = CaseSizes.label(size);
      await page.open(harness, { size, requested: LIGHT });
      await page.settle();
      const check = async (state: string): Promise<ChromeMeasurement> => {
        const measurement = await measureChrome(page, root);
        problems.push(
          ...[
            ...MeasuredChrome.of(measurement).problems(harness.host),
            ...new AbsentIslands(harness.absent).problems(
              new Set(Object.keys(measurement.islands)),
            ),
          ].map((problem) => `[${at}, ${state}] ${problem}`),
        );
        return measurement;
      };
      const opened = await check("as opened");
      problems.push(
        ...(await new ShellCasePage(page, root).popupGeometry(opened)).map(
          (problem) => `[${at}] ${problem}`,
        ),
      );
      const toast = harness.show?.toast;
      if (toast) {
        await toast(page.raw, GEOMETRY_TOAST);
        await page.settle();
        await check("with a toast");
      }
      for (const island of SHOWN_ISLANDS) {
        const show = harness.show?.[island];
        if (!show) continue;
        await show(page.raw);
        await page.settle();
        await check(`after show.${island}`);
        if (island === "problems" && harness.host !== "ide") {
          await new ShellCasePage(page, root).withProblemsListOpen(() =>
            check("with the problems list open"),
          );
        }
      }
      const emptyState = harness.show?.emptyState;
      if (emptyState) {
        await emptyState(page.raw);
        await page.settle();
        await check("after show.emptyState");
      }
    }
    return new CaseOutcome("geometry", harness.host).finish(problems, [
      ...HarnessHooks.of(harness).missing("the geometry"),
      ...HarnessHooks.of(harness).webSkips({
        toast: "the geometry of the toast stack",
        emptyState: "the geometry of the start screen",
      }),
    ]);
  },
};
