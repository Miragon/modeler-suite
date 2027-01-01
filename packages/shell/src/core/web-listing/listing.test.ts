import { WebListingSite } from "./site.js";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_LICENSE_URL,
  LISTING_IMAGE_FILE,
  MAX_DESCRIPTION_LENGTH,
  parseWebListing,
  type WebListing,
} from "./listing.js";
import { geistFontUrl } from "./not-found-page.js";

const listed = {
  name: "Wardley Maps Modeler",
  claim: "See where your strategy should move.",
  description: "Draw Wardley Maps in your browser.",
  keywords: ["wardley map", "strategy"],
  url: "https://wardley-maps.modeler.miragon.io/",
  docsUrl: "https://miragon.github.io/modeler-suite/modelers/wardley-maps",
  image: "docs/screenshots/editor.png",
};
const { url: _url, image: _image, ...unaddressed } = listed;
const GPL = "https://spdx.org/licenses/GPL-3.0-or-later.html";

describe("parseWebListing", () => {
  it("takes a complete listing as it is", () => {
    expect(parseWebListing(listed)).toEqual(listed);
    expect(parseWebListing(unaddressed)).toEqual(unaddressed);
    expect(parseWebListing({ ...listed, license: GPL })).toEqual({ ...listed, license: GPL });
  });

  it.each<[string, unknown, string]>([
    ["no object", "listing", "must be an object"],
    ["a missing name", { ...listed, name: undefined }, `"name" must be a non-empty text`],
    ["a blank claim", { ...listed, claim: "  " }, `"claim" must be a non-empty text`],
    ["no keywords", { ...listed, keywords: [] }, `"keywords" must be a list`],
    ["a blank keyword", { ...listed, keywords: ["map", ""] }, `"keywords" must be a list`],
    ["an http url", { ...listed, url: "http://example.org/" }, `"url" must be an https address`],
    ["a url without slash", { ...listed, url: "https://example.org" }, `"url" must end in "/"`],
    ["a relative docs url", { ...listed, docsUrl: "/docs" }, `"docsUrl" must be an https address`],
    ["an image without url", { ...unaddressed, image: "a.png" }, `"image" needs a "url"`],
    ["a licence by its name", { ...listed, license: "MIT" }, `"license" must be an https address`],
    ["a blank licence", { ...listed, license: " " }, `"license" must be a non-empty text`],
    ["an unknown field", { ...listed, titel: "Typo" }, `unknown field "titel"`],
    [
      "a long description",
      { ...listed, description: "x".repeat(MAX_DESCRIPTION_LENGTH + 1) },
      `has ${MAX_DESCRIPTION_LENGTH + 1} characters`,
    ],
  ])("refuses %s and names the field", (_case, input, message) => {
    expect(() => parseWebListing(input)).toThrow(message);
  });
});

describe("WebListingSite.headMarkup", () => {
  const listing = parseWebListing(listed);

  it("writes description, canonical, Open Graph, Twitter and JSON-LD", () => {
    const markup = WebListingSite.of(listing).headMarkup();
    expect(markup).toContain(`<meta name="description" content="${listed.description}">`);
    expect(markup).toContain(`<link rel="canonical" href="${listed.url}">`);
    expect(markup).toContain(`<meta property="og:title" content="${listed.name}">`);
    expect(markup).toContain(`<meta property="og:url" content="${listed.url}">`);
    expect(markup).toContain(
      `<meta property="og:image" content="${listed.url}${LISTING_IMAGE_FILE}">`,
    );
    expect(markup).toContain(`<meta name="twitter:card" content="summary_large_image">`);
    const jsonLd = /<script type="application\/ld\+json">(.*)<\/script>/.exec(markup)?.[1];
    expect(JSON.parse(jsonLd ?? "")).toEqual(WebListingSite.of(listing).softwareApplication());
  });

  it("leaves canonical, og:url and the image out without an address", () => {
    const markup = WebListingSite.of(parseWebListing(unaddressed)).headMarkup();
    expect(markup).not.toContain("canonical");
    expect(markup).not.toContain("og:url");
    expect(markup).not.toContain("image");
    expect(markup).toContain(`<meta name="twitter:card" content="summary">`);
  });

  it("escapes every text, and no value ends the JSON-LD script", () => {
    const hostile: WebListing = {
      ...listing,
      name: `Maps "&" <Modeler>`,
      description: "</script><script>alert(1)</script>",
    };
    const markup = WebListingSite.of(hostile).headMarkup();
    expect(markup).toContain(`content="Maps &quot;&amp;&quot; &lt;Modeler&gt;"`);
    expect(markup.match(/<\/script>/g)).toHaveLength(1);
    expect(markup).not.toContain("<script>alert");
  });
});

describe("WebListingSite.softwareApplication", () => {
  it("describes a free web app of Miragon with its docs", () => {
    expect(WebListingSite.of(parseWebListing(listed)).softwareApplication()).toMatchObject({
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: listed.name,
      url: listed.url,
      offers: { "@type": "Offer", price: "0" },
      keywords: "wardley map, strategy",
      softwareHelp: { url: listed.docsUrl },
    });
  });

  it("names the MIT License without a licence of the listing's own", () => {
    expect(DEFAULT_LICENSE_URL).toBe("https://opensource.org/licenses/MIT");
    expect(WebListingSite.of(parseWebListing(listed)).softwareApplication().license).toBe(
      DEFAULT_LICENSE_URL,
    );
  });

  it("names the listing's licence where it has one", () => {
    const listing = parseWebListing({ ...listed, license: GPL });
    const site = WebListingSite.of(listing);
    expect(site.softwareApplication().license).toBe(GPL);
    const jsonLd = /<script type="application\/ld\+json">(.*)<\/script>/.exec(
      site.headMarkup(),
    )?.[1];
    expect(JSON.parse(jsonLd ?? "")).toMatchObject({ license: GPL });
  });
});

describe("WebListingSite.robotsTxt and sitemapXml", () => {
  it("allow every path and name the sitemap of the address", () => {
    const listing = parseWebListing(listed);
    expect(WebListingSite.of(listing).robotsTxt()).toBe(
      `User-agent: *\nAllow: /\n\nSitemap: ${listed.url}sitemap.xml\n`,
    );
    expect(WebListingSite.of(listing).sitemapXml()).toContain(
      `<url><loc>${listed.url}</loc></url>`,
    );
  });

  it("have no sitemap without an address", () => {
    const listing = parseWebListing(unaddressed);
    expect(WebListingSite.of(listing).robotsTxt()).toBe("User-agent: *\nAllow: /\n");
    expect(WebListingSite.of(listing).sitemapXml()).toBeUndefined();
  });
});

describe("WebListingSite.notFoundPage", () => {
  const options = {
    themes: ["light"] as const,
    themeColors: { light: "#335DE5", dark: "#1D1D1D" },
    tokensCss: ":root { --cd-ui-text: #1D1D1D; }",
    komet: "/miragon-komet-blau.svg",
  };

  it("is a page of its own that sends people to the modeler and the docs", () => {
    const page = WebListingSite.of(parseWebListing(listed)).notFoundPage(options);
    expect(page).toMatch(/^<!doctype html>/);
    expect(page).toContain(`<meta name="robots" content="noindex">`);
    expect(page).toContain(`data-cd-theme="light"`);
    expect(page).toContain(options.tokensCss);
    expect(page).toContain(`<h1 class="not-found-title" id="not-found-title">Nothing here</h1>`);
    expect(page).toContain(
      `<p class="not-found-text">See where your strategy should move: the modeler runs right in your browser.</p>`,
    );
    expect(page).toContain(`href="/">Start a diagram</a>`);
    expect(page).toContain(`href="${listed.docsUrl}">Read the docs</a>`);
    expect(page).toContain(`src="/miragon-komet-blau.svg"`);
  });

  it("writes in Geist when the build hands its file, and in the system sans without", () => {
    const font = "/assets/geist-latin-wght-normal-BgDaEnEv.woff2";
    expect(WebListingSite.of(parseWebListing(listed)).notFoundPage({ ...options, font })).toContain(
      `src: url("${font}") format("woff2")`,
    );
    expect(WebListingSite.of(parseWebListing(listed)).notFoundPage(options)).not.toContain(
      "@font-face",
    );
  });

  it("finds the build's Geist file for Latin among its file names", () => {
    expect(
      geistFontUrl([
        "index.html",
        "assets/geist-latin-ext-wght-normal-DC-KSUi6.woff2",
        "assets/geist-latin-wght-italic-dTnRTFFJ.woff2",
        "assets/geist-latin-wght-normal-BgDaEnEv.woff2",
      ]),
    ).toBe("/assets/geist-latin-wght-normal-BgDaEnEv.woff2");
    expect(geistFontUrl(["assets/geist-mono-latin-wght-normal-X.woff2"])).toBeUndefined();
  });

  it("follows the system mode where the modeler can show dark", () => {
    const page = WebListingSite.of(parseWebListing(listed)).notFoundPage({
      ...options,
      themes: ["light", "dark"],
    });
    expect(page).toContain(`data-cd-theme="system"`);
    expect(page).toContain(`<meta name="color-scheme" content="light dark">`);
  });

  it("reads only roles, the radii and shadows, and the primary button's fixed fill", () => {
    const page = WebListingSite.of(parseWebListing(listed)).notFoundPage({
      ...options,
      tokensCss: "",
    });
    const style = /<style>([\s\S]*)<\/style>/.exec(page)?.[1] ?? "";
    const variables = new Set(style.match(/var\(--[a-z0-9-]+\)/g));
    const allowed = /^var\(--cd-(ui-[a-z-]+|radius-[a-z]+|shadow-\d|blau|blau-link|weiss)\)$/;
    expect(variables.size).toBeGreaterThan(0);
    expect([...variables].filter((variable) => !allowed.test(variable))).toEqual([]);
    expect(style).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});
