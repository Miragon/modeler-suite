import { describe, expect, it } from "vitest";
import {
  LISTING_MARKER,
  NOT_FOUND_FILE,
  webListingBuildProblems,
  webListingFiles,
} from "./build.js";
import { LISTING_IMAGE_FILE, parseWebListing, webListingMarkup } from "./listing.js";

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
const notFound = {
  themes: ["light"] as const,
  themeColors: { light: "#335DE5", dark: "#1D1D1D" },
  tokensCss: "",
  komet: "/miragon-komet-blau.svg",
};
const page = (markup: string): string => `<html><head>${markup}</head><body></body></html>`;

describe("webListingFiles", () => {
  it("writes robots.txt, the sitemap and the 404 page", () => {
    expect(Object.keys(webListingFiles(listing, notFound)).sort()).toEqual(
      [NOT_FOUND_FILE, "robots.txt", "sitemap.xml"].sort(),
    );
  });

  it("writes no sitemap without an address", () => {
    expect(Object.keys(webListingFiles(parseWebListing(unaddressed), notFound))).not.toContain(
      "sitemap.xml",
    );
  });
});

describe("webListingBuildProblems", () => {
  const html = page(webListingMarkup(listing));
  const files = [
    "index.html",
    ...Object.keys(webListingFiles(listing, notFound)),
    LISTING_IMAGE_FILE,
  ];

  it("finds nothing in a whole build", () => {
    expect(webListingBuildProblems(html, files)).toEqual([]);
  });

  it("names the marker, the missing head and every missing file", () => {
    expect(webListingBuildProblems(page(LISTING_MARKER), ["index.html"])).toEqual([
      "index.html still has the listing marker",
      "index.html has no description",
      "index.html has no SoftwareApplication JSON-LD",
      "the build has no robots.txt",
      `the build has no ${NOT_FOUND_FILE}`,
    ]);
    expect(webListingBuildProblems(html, ["index.html", "robots.txt", NOT_FOUND_FILE])).toEqual([
      "the build has no sitemap.xml",
      `the build has no ${LISTING_IMAGE_FILE}`,
    ]);
  });

  it("refuses JSON-LD that does not parse or names another type", () => {
    const broken = html.replace(/"@type":"SoftwareApplication"/, `"@type":"WebSite"`);
    expect(webListingBuildProblems(broken, files)).toEqual([
      "index.html has no SoftwareApplication JSON-LD",
    ]);
    const unparsable = html.replace(
      `<script type="application/ld+json">{`,
      `<script type="application/ld+json">{{`,
    );
    expect(webListingBuildProblems(unparsable, files)).toEqual([
      "index.html has no SoftwareApplication JSON-LD",
    ]);
  });
});
