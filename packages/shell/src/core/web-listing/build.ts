import { LISTING_IMAGE_FILE, robotsTxt, sitemapXml, type WebListing } from "./listing.js";
import { webNotFoundPage, type NotFoundPageOptions } from "./not-found-page.js";
import { PRERENDERED_ATTRIBUTE, START_MARKER } from "./start.js";

/** The marker in `index.html` that the head markup of `webListingMarkup` replaces. */
export const LISTING_MARKER = "<!-- miragon-listing -->";

/** The page Netlify answers an unknown path with, with status 404 and no configuration. */
export const NOT_FOUND_FILE = "404.html";

/**
 * The text files the web app's build writes beside `index.html`, by file name: `robots.txt`,
 * `sitemap.xml` when the listing has an address, and `404.html`. The listing's image is a file of
 * the modeler and stays with the build that copies it to `LISTING_IMAGE_FILE`.
 */
export function webListingFiles(
  listing: WebListing,
  notFound: NotFoundPageOptions,
): Readonly<Record<string, string>> {
  const sitemap = sitemapXml(listing);
  return {
    "robots.txt": robotsTxt(listing),
    ...(sitemap === undefined ? {} : { "sitemap.xml": sitemap }),
    [NOT_FOUND_FILE]: webNotFoundPage(listing, notFound),
  };
}

/**
 * What a built web app lacks of its listing, for its `check-build.mjs`: `html` is the built
 * `index.html`, `files` the names of the files beside it. Empty when the markers are replaced, the
 * description, a `SoftwareApplication` JSON-LD and the static start screen with its heading are
 * there, and `robots.txt`, `404.html`, with a canonical link `sitemap.xml` and with an `og:image`
 * the preview image are beside it.
 */
export function webListingBuildProblems(html: string, files: readonly string[]): string[] {
  const problems: string[] = [];
  if (html.includes(LISTING_MARKER)) problems.push("index.html still has the listing marker");
  if (!/<meta name="description" content="[^"]+">/.test(html)) {
    problems.push("index.html has no description");
  }
  if (!holdsSoftwareApplication(html)) {
    problems.push("index.html has no SoftwareApplication JSON-LD");
  }
  if (html.includes(START_MARKER)) problems.push("index.html still has the start screen marker");
  else if (!holdsStaticHeading(html)) {
    problems.push("index.html has no static start screen with a heading");
  }
  const required = [
    "robots.txt",
    NOT_FOUND_FILE,
    ...(html.includes(`rel="canonical"`) ? ["sitemap.xml"] : []),
    ...(html.includes(`property="og:image"`) ? [LISTING_IMAGE_FILE] : []),
  ];
  for (const file of required) {
    if (!files.includes(file)) problems.push(`the build has no ${file}`);
  }
  return problems;
}

/** Whether the static start screen has a heading with text, found by position. */
function holdsStaticHeading(html: string): boolean {
  const wrapper = html.indexOf(PRERENDERED_ATTRIBUTE);
  if (wrapper === -1) return false;
  const heading = html.indexOf("<h1", wrapper);
  if (heading === -1) return false;
  const textStart = html.indexOf(">", heading) + 1;
  const textEnd = html.indexOf("</h1>", textStart);
  return textStart > 0 && textEnd !== -1 && html.slice(textStart, textEnd).trim() !== "";
}

function holdsSoftwareApplication(html: string): boolean {
  // Found by position, not by a regular expression: a built page is no input to backtrack on.
  const opening = '<script type="application/ld+json">';
  const start = html.indexOf(opening);
  const end = start === -1 ? -1 : html.indexOf("</script>", start + opening.length);
  if (end === -1) return false;
  const json = html.slice(start + opening.length, end);
  try {
    return (JSON.parse(json) as { "@type"?: unknown })["@type"] === "SoftwareApplication";
  } catch {
    return false;
  }
}
