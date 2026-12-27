import { LIGHT } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";
import { type ChromeMeasurement, DEFAULT_ROOT } from "./geometry.js";
import { measureChrome, MeasuredChrome } from "./measured-chrome.js";
import type { ShellConformanceCase, ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import { LegalLine } from "./popover-checks.js";
import { TopRow, PrimaryTooltip, LegalLinks, ZoomRow } from "./top-row-checks.js";
import { WebProbes } from "./web-facts.js";
import { KitPage } from "./kit-page.js";
import { NARROWEST_STEP, WebCasePage, WIDEST_STEP } from "./web-case-page.js";

/** The narrowest container the legal line must still hold every link in (320 CSS px, WCAG 1.4.10). */
const PHONE_WIDTH = 320;
export const webChromeCase: ShellConformanceCase = {
  name: "webChrome",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    await page.open(harness, { size, requested: LIGHT });
    await page.settle();
    const problems: string[] = [];
    if (harness.host !== "web") {
      const measurement = await measureChrome(page, root);
      for (const island of ["primary", "legal", "empty-state", "drop-zone"] as const) {
        if (measurement.islands[island]) {
          problems.push(
            `${island}: visible in the ${harness.host} host; it belongs to the web app (guide §5.2)`,
          );
        }
      }
      return new CaseOutcome("webChrome", harness.host).finish(problems, []);
    }

    const facts = await new WebCasePage(page, root).aria();
    if (facts) problems.push(...new LegalLinks(facts.legalLinks).problems());
    const name = (facts?.primary?.attributes["aria-label"] ?? "").trim();
    problems.push(...(await new WebCasePage(page, root).primaryActivation()));

    const { samples, measurements } = await new WebCasePage(page, root).rowSamples(size.height);
    const bottomRowProblems = (measurement: ChromeMeasurement) => [
      ...MeasuredChrome.of(measurement)
        .webRowProblems("web")
        .map((problem) => `[${Math.round(measurement.container.width)}px wide] ${problem}`),
      ...new ZoomRow(measurement.islands.zoom).bottomProblems(
        measurement.open.zoomRaised,
        measurement.container,
        measurement.islands.legal?.height,
      ),
    ];
    for (const measurement of measurements) problems.push(...bottomRowProblems(measurement));
    // The 24px steps can pass over the 8px limit of the raised zoom row; measure on both sides of it.
    const widest = measurements[0];
    if (widest) {
      const frame = WIDEST_STEP - widest.container.width;
      for (const probe of MeasuredChrome.of(widest).zoomRowProbes()) {
        await page.setViewportSize({ width: probe.width + frame, height: size.height });
        await page.settle();
        problems.push(...bottomRowProblems(await measureChrome(page, root)));
      }
    }
    if (samples.some((sample) => sample.primary)) {
      const withLabel = new TopRow(samples).labelledWidth();
      if (withLabel === undefined) {
        problems.push(
          `primary: never shows its label between ${WIDEST_STEP}px and ${NARROWEST_STEP}px; it collapses only when the top row gets tight (guide §5.15)`,
        );
      } else {
        problems.push(...new TopRow(samples).problems(withLabel, name));
      }
      const collapsed = samples.find((sample) => sample.primary?.collapsed);
      const labelled = samples.find((sample) => sample.primary && !sample.primary.collapsed);
      for (const sample of [labelled, collapsed]) {
        if (!sample?.primary) continue;
        const width = sample.container.width;
        const tooltip = await new WebCasePage(page, root).primaryTooltipAt(width, size.height);
        problems.push(
          ...new PrimaryTooltip(tooltip).problems(sample.primary.collapsed, name, width),
        );
      }
    }

    // The narrowest phone: the legal line wraps rather than cutting off Datenschutz.
    await page.setViewportSize({ width: PHONE_WIDTH, height: size.height });
    await page.settle();
    const legalLine = await page.inPage(WebProbes.legalLineProbe, { root });
    if (legalLine)
      problems.push(
        ...new LegalLine(legalLine).reachProblems(),
        ...new LegalLine(legalLine).wrapProblems(),
      );
    problems.push(...(await new WebCasePage(page, root).stackOnWrappedLine(harness)));

    await page.setViewportSize({ width: size.width, height: size.height });
    await page.settle();
    problems.push(...(await new WebCasePage(page, root).fileEntryProblems()));
    problems.push(...(await new WebCasePage(page, root).lockedFileProblems(harness)));
    return new CaseOutcome("webChrome", harness.host).finish([...new Set(problems)], []);
  },
};
