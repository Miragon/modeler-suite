import { WebListingSite, MAX_DESCRIPTION_LENGTH, type WebListing } from "../core/index.js";
import type { DiscoverabilityFacts } from "./discoverability-facts.js";

/** Search engines cut a longer title off in the result. */
export const MAX_TITLE_LENGTH = 60;

/**
 * What the web app's page tells search engines and link previews, judged against its listing.
 */
export class DiscoverabilityChecks {
  readonly #facts: DiscoverabilityFacts;

  constructor(facts: DiscoverabilityFacts) {
    this.#facts = facts;
  }

  /**
   * What the opened page's head lacks or says otherwise than its listing: a title within
   * `MAX_TITLE_LENGTH`, one description equal to the listing's and within `MAX_DESCRIPTION_LENGTH`,
   * the Open Graph and Twitter tags of `WebListingSite.headMarkup`, one canonical link and `og:url` exactly
   * where the listing has an address, the image exactly where it has one, and one JSON-LD that equals
   * `WebListingSite.softwareApplication`.
   */
  problems(listing: WebListing): string[] {
    const facts = this.#facts;
    const problems: string[] = [];
    if (facts.title.trim() === "") problems.push("the page has no title");
    else if (facts.title.length > MAX_TITLE_LENGTH) {
      problems.push(
        `the title "${facts.title}" has ${facts.title.length} characters, more than ${MAX_TITLE_LENGTH}`,
      );
    }
    const description = facts.metas["description"]?.[0];
    if (description !== undefined && description.length > MAX_DESCRIPTION_LENGTH) {
      problems.push(
        `the description has ${description.length} characters, more than ${MAX_DESCRIPTION_LENGTH}`,
      );
    }
    const imageUrl = WebListingSite.of(listing).imageUrl();
    const expected: Record<string, string | undefined> = {
      description: listing.description,
      "og:type": "website",
      "og:site_name": "Miragon",
      "og:title": listing.name,
      "og:description": listing.description,
      "og:url": listing.url,
      "og:image": imageUrl,
      "twitter:card": imageUrl ? "summary_large_image" : "summary",
      "twitter:title": listing.name,
      "twitter:description": listing.description,
      "twitter:image": imageUrl,
    };
    for (const [name, want] of Object.entries(expected)) {
      problems.push(
        ...DiscoverabilityChecks.#tagProblems(`<meta> "${name}"`, facts.metas[name] ?? [], want),
      );
    }
    problems.push(
      ...DiscoverabilityChecks.#tagProblems(
        `<link rel="canonical">`,
        facts.canonicals,
        listing.url,
      ),
    );
    problems.push(...DiscoverabilityChecks.#jsonLdProblems(facts.jsonLd, listing));
    return problems;
  }

  static #tagProblems(tag: string, found: readonly string[], want: string | undefined): string[] {
    if (want === undefined) {
      return found.length === 0 ? [] : [`the page has ${tag}, but the listing has no value for it`];
    }
    if (found.length === 0) return [`the page has no ${tag}; the listing says "${want}"`];
    if (found.length > 1) return [`the page has ${found.length} ${tag}, one is expected`];
    return found[0] === want ? [] : [`${tag} is "${found[0]}", the listing says "${want}"`];
  }

  static #jsonLdProblems(scripts: readonly string[], listing: WebListing): string[] {
    if (scripts.length !== 1) {
      return [
        `the page has ${scripts.length} JSON-LD scripts, one SoftwareApplication is expected`,
      ];
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(scripts[0]!);
    } catch (error) {
      return [`the JSON-LD does not parse: ${String(error)}`];
    }
    const want = JSON.stringify(WebListingSite.of(listing).softwareApplication());
    return JSON.stringify(parsed) === want
      ? []
      : [`the JSON-LD is ${JSON.stringify(parsed)}, the listing makes ${want}`];
  }
}
