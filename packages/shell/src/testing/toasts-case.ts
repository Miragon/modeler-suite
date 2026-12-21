import { LIGHT } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";
import { DEFAULT_ROOT } from "./geometry.js";
import type { ShellConformanceCase, ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import { PageProbes } from "./page-tools.js";
import { HarnessHooks } from "./harness-hooks.js";
import { KitPage } from "./kit-page.js";
import { WebCasePage } from "./web-case-page.js";
import { ToastCasePage } from "./toast-case-page.js";

export const toastsCase: ShellConformanceCase = {
  name: "toasts",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    HarnessHooks.of(harness).assertConsistent("toasts", ["toast"]);
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    const show = harness.show?.toast;
    if (harness.host !== "web") {
      const host = harness.host === "ide" ? "IDE" : "embedded";
      const owner =
        harness.host === "ide"
          ? "the extension shows the host's notification (guide §13.5)"
          : "the embedding host shows its own feedback (guide §5.2, §9)";
      await page.open(harness, { size, requested: LIGHT });
      if (show)
        await show(page.raw, {
          status: "success",
          text: `Conformance: a toast in the ${host} host`,
        });
      await page.settle();
      const facts = await new ToastCasePage(page, root).toasts();
      const problems: string[] = [];
      if (facts?.stack) {
        problems.push(
          `toasts: the ${host} host renders a toast stack [data-chrome="toasts"]; it shows no toasts, ${owner}`,
        );
      }
      if ((facts?.toasts.length ?? 0) > 0 || (facts?.strays.length ?? 0) > 0) {
        problems.push(`toasts: show.toast shows a toast in the ${host} host; ${owner}`);
      }
      return new CaseOutcome("toasts", harness.host).finish(problems, []);
    }
    if (!show)
      return HarnessHooks.of(harness).unfed("toast")
        ? WebCasePage.skipFor("toast", "the toasts")
        : undefined;

    await page.open(harness, { size, requested: LIGHT });
    await page.settle();
    const lang = await page.inPage(PageProbes.documentLangProbe, null);
    await new ToastCasePage(page, root).dismissAll();
    const problems = [
      ...(await new ToastCasePage(page, root).toastAnatomy(show, lang)),
      ...(await new ToastCasePage(page, root).toastStack(show)),
      ...(await new ToastCasePage(page, root).toastTiming(show)),
      ...(await new ToastCasePage(page, root).toastLift(harness, show)),
      ...(await new ToastCasePage(page, root).toastAboveModal(show)),
    ];
    return new CaseOutcome("toasts", harness.host).finish(problems, []);
  },
};
