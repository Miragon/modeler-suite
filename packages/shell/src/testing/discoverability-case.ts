import { LIGHT } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";
import { DiscoverabilityChecks } from "./discoverability-checks.js";
import { DiscoverabilityProbes } from "./discoverability-facts.js";
import type { ShellConformanceCase, ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import { KitPage } from "./kit-page.js";

/**
 * Web host: the head of a fresh visit (`show.emptyState`, else the opened default document) against
 * `harness.listing`, as search engines and link previews read it (see `DiscoverabilityChecks#problems`).
 * Skipped with `hook: "listing"` without one. Other hosts serve no page of their own to a search
 * engine and pass with nothing to verify.
 */
export const discoverabilityCase: ShellConformanceCase = {
  name: "discoverability",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    if (harness.host !== "web") return undefined;
    const listing = harness.listing;
    if (!listing) {
      return {
        skipped: [
          {
            hook: "listing",
            reason:
              "harness.listing is undefined: the head search engines and link previews read was not verified",
          },
        ],
      };
    }
    await harness.open(page.raw, { size: new CaseSizes(harness.sizes).first(), requested: LIGHT });
    // A search engine reads the page a fresh visit gets, before a document names the tab.
    if (harness.show?.emptyState) await harness.show.emptyState(page.raw);
    await page.settle();
    const facts = await page.inPage(DiscoverabilityProbes.discoverabilityProbe, null);
    return new CaseOutcome("discoverability", harness.host).finish(
      new DiscoverabilityChecks(facts).problems(listing),
      [],
    );
  },
};
