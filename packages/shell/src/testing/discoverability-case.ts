import { DEFAULT_SIZES, LIGHT, finish } from "./case-tools.js";
import { discoverabilityProblems } from "./discoverability-checks.js";
import { discoverabilityProbe } from "./discoverability-facts.js";
import type { ShellConformanceCase, ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import { inPage, settle } from "./page-tools.js";

/**
 * Web host: the head of a fresh visit (`show.emptyState`, else the opened default document) against
 * `harness.listing`, as search engines and link previews read it (see `discoverabilityProblems`).
 * Skipped with `hook: "listing"` without one. Other hosts serve no page of their own to a search
 * engine and pass with nothing to verify.
 */
export const discoverabilityCase: ShellConformanceCase = {
  name: "discoverability",
  async run<P extends PageLike>(page: P, harness: ShellConformanceHarness<P>) {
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
    await harness.open(page, { size: (harness.sizes ?? DEFAULT_SIZES)[0]!, requested: LIGHT });
    // A search engine reads the page a fresh visit gets, before a document names the tab.
    if (harness.show?.emptyState) await harness.show.emptyState(page);
    await settle(page);
    const facts = await inPage(page, discoverabilityProbe, null);
    return finish("discoverability", harness.host, discoverabilityProblems(facts, listing), []);
  },
};
