import { type Appearance } from "../core/index.js";
import { Surround } from "./checks.js";
import { AppearanceCheck } from "./appearance-check.js";
import { ShellProbes } from "./facts.js";
import { DEFAULT_ROOT } from "./geometry.js";
import type { ShellConformanceCase, ShellConformanceHarness, ShellSkip } from "./harness.js";
import type { PageLike } from "./page.js";
import { PageProbes } from "./page-tools.js";
import { WebMenuEntries, WebModeCheck } from "./web-checks.js";
import { LIGHT } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";

import { KitPage } from "./kit-page.js";
import { ColorCasePage } from "./color-case-page.js";

/** Requested from the modeler by the appearance case (VS Code Dark, High Contrast, High Contrast Light). */
const REQUESTED_APPEARANCES: readonly Appearance[] = [
  { theme: "dark" },
  { theme: "dark", kontrast: "hoch" },
  { theme: "light", kontrast: "hoch" },
];

export const appearanceCase: ShellConformanceCase = {
  name: "appearance",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    const problems: string[] = [];
    const skipped: ShellSkip[] = [];
    const web = harness.host === "web";
    // Without emulateMedia the web app's system preference stays the browser's light default.
    const emulated = !web || page.raw.emulateMedia !== undefined;
    if (!emulated) {
      skipped.push({
        hook: "open",
        reason:
          "page.emulateMedia is undefined: the web app's mode under a dark system and under high contrast was not verified",
      });
    }
    let switched = false;
    const runs = [undefined, ...(harness.documents ?? [])].flatMap((document) =>
      (emulated ? REQUESTED_APPEARANCES : [LIGHT]).map((requested) => ({ document, requested })),
    );
    for (const { document, requested } of runs) {
      const at = `${document === undefined ? "" : `[document "${document}"] `}[requested ${ColorCasePage.appearanceLabel(requested)}]`;
      await page.open(harness, {
        size,
        requested,
        ...(document === undefined ? {} : { document }),
      });
      if (harness.host === "embedded") {
        // The foreign page itself in that mode: a themed page around the modeler (guide §13.3).
        await page.inPage(PageProbes.hostPageModeProbe, {
          theme: requested.theme,
          kontrast: requested.kontrast ?? null,
        });
      }
      await page.settle();
      const facts = await new ColorCasePage(page, root).appearanceFacts();
      if (!facts) {
        problems.push(`${at} no element matches the shell root selector "${root}"`);
        continue;
      }
      const webChoice = web ? "system" : undefined;
      const verdict = new AppearanceCheck({
        facts,
        host: harness.host,
        requested,
        themes: harness.themes,
        webChoice,
      }).verdict();
      problems.push(...verdict.problems.map((problem) => `${at} ${problem}`));
      const surround = await page.inPage(ShellProbes.surroundProbe, { root });
      if (surround)
        problems.push(...new Surround(surround).problems().map((problem) => `${at} ${problem}`));
      problems.push(
        ...(await new ColorCasePage(page, root).paletteColorWalk()).map(
          (problem) => `${at} ${problem}`,
        ),
      );
      if (web) {
        problems.push(
          ...new WebModeCheck(await ColorCasePage.webMode(page))
            .problems(harness.themes, "system", undefined)
            .map((problem) => `${at} ${problem}`),
          ...new WebMenuEntries(await page.menuEntries(root))
            .lightOnlyProblems(harness.themes)
            .map((problem) => `${at} ${problem}`),
        );
        if (harness.themes.includes("dark") && !switched && requested.theme === "dark") {
          switched = true;
          problems.push(
            ...(
              await new ColorCasePage(page, root).appearanceSwitchProblems(harness, requested)
            ).map((problem) => `${at} ${problem}`),
          );
        }
      }
    }
    return new CaseOutcome("appearance", harness.host).finish(problems, skipped);
  },
};
