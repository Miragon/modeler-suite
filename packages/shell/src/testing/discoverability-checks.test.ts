import { describe, expect, it } from "vitest";
import { parseWebListing, webListingMarkup, type WebListing } from "../core/index.js";
import { MAX_TITLE_LENGTH, discoverabilityProblems } from "./discoverability-checks.js";
import type { DiscoverabilityFacts } from "./discoverability-facts.js";

const listing = parseWebListing({
  name: "Wardley Maps Modeler",
  claim: "See where your strategy should move.",
  description: "Draw Wardley Maps in your browser.",
  keywords: ["wardley map"],
  url: "https://wardley-maps.modeler.miragon.io/",
  docsUrl: "https://miragon.github.io/modeler-suite/modelers/wardley-maps",
  image: "docs/screenshots/editor.png",
});
const { url: _url, image: _image, ...unaddressed } = listing;

/** The facts of a page whose head holds exactly the listing's markup, read as the probe reads it. */
function factsOf(of: WebListing, title = of.name): DiscoverabilityFacts {
  const markup = webListingMarkup(of);
  const metas: Record<string, string[]> = {};
  for (const [, key, content] of markup.matchAll(
    /<meta (?:name|property)="([^"]+)" content="([^"]*)">/g,
  )) {
    (metas[key!] ??= []).push(content!.replace(/&#39;/g, "'").replace(/&amp;/g, "&"));
  }
  return {
    title,
    metas,
    canonicals: [...markup.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map(
      (match) => match[1]!,
    ),
    jsonLd: [...markup.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(
      (match) => match[1]!,
    ),
  };
}

describe("discoverabilityProblems", () => {
  it("finds nothing in a head written from the listing, with and without an address", () => {
    expect(discoverabilityProblems(factsOf(listing), listing)).toEqual([]);
    const plain = parseWebListing(unaddressed);
    expect(discoverabilityProblems(factsOf(plain), plain)).toEqual([]);
  });

  it("names a missing or long title", () => {
    expect(discoverabilityProblems(factsOf(listing, " "), listing)).toEqual([
      "the page has no title",
    ]);
    const long = "x".repeat(MAX_TITLE_LENGTH + 1);
    expect(discoverabilityProblems(factsOf(listing, long), listing)).toEqual([
      `the title "${long}" has ${MAX_TITLE_LENGTH + 1} characters, more than ${MAX_TITLE_LENGTH}`,
    ]);
  });

  it("names a tag that is missing, repeated or says otherwise than the listing", () => {
    const facts = factsOf(listing);
    const { description: _description, ...withoutDescription } = facts.metas;
    expect(discoverabilityProblems({ ...facts, metas: withoutDescription }, listing)).toEqual([
      `the page has no <meta> "description"; the listing says "${listing.description}"`,
    ]);
    expect(
      discoverabilityProblems({ ...facts, canonicals: [listing.url!, listing.url!] }, listing),
    ).toEqual([`the page has 2 <link rel="canonical">, one is expected`]);
    expect(
      discoverabilityProblems(
        { ...facts, metas: { ...facts.metas, "og:title": ["Another Modeler"] } },
        listing,
      ),
    ).toEqual([`<meta> "og:title" is "Another Modeler", the listing says "${listing.name}"`]);
  });

  it("names a canonical link on a page whose listing has no address", () => {
    const plain = parseWebListing(unaddressed);
    const facts = { ...factsOf(plain), canonicals: ["https://example.org/"] };
    expect(discoverabilityProblems(facts, plain)).toEqual([
      `the page has <link rel="canonical">, but the listing has no value for it`,
    ]);
  });

  it("names JSON-LD that is missing, broken or another listing's", () => {
    const facts = factsOf(listing);
    expect(discoverabilityProblems({ ...facts, jsonLd: [] }, listing)).toEqual([
      "the page has 0 JSON-LD scripts, one SoftwareApplication is expected",
    ]);
    expect(discoverabilityProblems({ ...facts, jsonLd: ["{"] }, listing)[0]).toMatch(
      /^the JSON-LD does not parse/,
    );
    const other = factsOf({ ...listing, name: "Another Modeler" }).jsonLd;
    expect(discoverabilityProblems({ ...facts, jsonLd: other }, listing)[0]).toMatch(
      /^the JSON-LD is .*"name":"Another Modeler"/,
    );
  });
});
