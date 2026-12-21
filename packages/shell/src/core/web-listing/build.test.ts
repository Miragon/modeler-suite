import { WebListingSite } from "./site.js";
import { describe, expect, it } from "vitest";
import { LISTING_MARKER, NOT_FOUND_FILE, webListingBuildProblems } from "./build.js";
import { LISTING_IMAGE_FILE, parseWebListing } from "./listing.js";
import { START_MARKER, webStartMarkup } from "./start.js";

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
const start = webStartMarkup({
  title: "Wardley Maps Modeler",
  text: "See where your strategy should move.",
  komet: "/miragon-komet-blau.svg",
  showExample: true,
  dropZone: true,
  openFile: { shortcut: true },
});
const page = (markup: string, body = start): string =>
  `<html><head>${markup}</head><body><div id="app">${body}</div></body></html>`;

describe("WebListingSite.files", () => {
  it("writes robots.txt, the sitemap and the 404 page", () => {
    expect(Object.keys(WebListingSite.of(listing).files(notFound)).sort()).toEqual(
      [NOT_FOUND_FILE, "robots.txt", "sitemap.xml"].sort(),
    );
  });

  it("writes no sitemap without an address", () => {
    expect(
      Object.keys(WebListingSite.of(parseWebListing(unaddressed)).files(notFound)),
    ).not.toContain("sitemap.xml");
  });
});

describe("webListingBuildProblems", () => {
  const html = page(WebListingSite.of(listing).headMarkup());
  const files = [
    "index.html",
    ...Object.keys(WebListingSite.of(listing).files(notFound)),
    LISTING_IMAGE_FILE,
  ];

  it("finds nothing in a whole build", () => {
    expect(webListingBuildProblems(html, files)).toEqual([]);
  });

  it("names the marker, the missing head and every missing file", () => {
    expect(webListingBuildProblems(page(LISTING_MARKER, START_MARKER), ["index.html"])).toEqual([
      "index.html still has the listing marker",
      "index.html has no description",
      "index.html has no SoftwareApplication JSON-LD",
      "index.html still has the start screen marker",
      "the build has no robots.txt",
      `the build has no ${NOT_FOUND_FILE}`,
    ]);
    expect(webListingBuildProblems(html, ["index.html", "robots.txt", NOT_FOUND_FILE])).toEqual([
      "the build has no sitemap.xml",
      `the build has no ${LISTING_IMAGE_FILE}`,
    ]);
  });

  it("names a page without the static start screen", () => {
    expect(
      webListingBuildProblems(page(WebListingSite.of(listing).headMarkup(), ""), files),
    ).toEqual(["index.html has no static start screen with a heading"]);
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
