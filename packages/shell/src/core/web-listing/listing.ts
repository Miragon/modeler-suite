/**
 * What search engines and link previews learn about a web app: one listing per modeler, kept in
 * `modelerSuite.listing` of its `package.json`. The web app's Vite config reads it with
 * `parseWebListing` and writes the head (`webListingMarkup`), `robots.txt`, `sitemap.xml` and the
 * 404 page from it.
 */
export interface WebListing {
  /** The app's name, as its `<title>` says it: "Wardley Maps Modeler". */
  readonly name: string;
  /** One sentence that says what the app is for, for people: the start screen and the 404 page. */
  readonly claim: string;
  /** The search result's text, at most `MAX_DESCRIPTION_LENGTH` characters. */
  readonly description: string;
  readonly keywords: readonly string[];
  /** The address the app is served at, `https://…/`; without one no canonical, sitemap or image. */
  readonly url?: string;
  /** The page of the docs site that explains the modeler. */
  readonly docsUrl: string;
  /**
   * The preview image's file, relative to the modeler's folder. The web app serves it as
   * `LISTING_IMAGE_FILE` next to its `index.html`; it needs `url`, link previews want an absolute
   * address.
   */
  readonly image?: string;
}

/** Where the web app serves the listing's image. */
export const LISTING_IMAGE_FILE = "preview.png";

/** Search engines cut a longer description off in the result. */
export const MAX_DESCRIPTION_LENGTH = 160;

const LISTING_FIELDS = [
  "name",
  "claim",
  "description",
  "keywords",
  "url",
  "docsUrl",
  "image",
] as const;

/**
 * The listing in `input`, checked: every text non-empty, the description within
 * `MAX_DESCRIPTION_LENGTH`, `url` and `docsUrl` absolute https addresses, `url` ending in "/",
 * `image` only with `url`, no unknown field. Throws an `Error` that names the field otherwise.
 */
export function parseWebListing(input: unknown): WebListing {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new Error("The listing must be an object");
  }
  const record = input as Record<string, unknown>;
  const unknownField = Object.keys(record).find(
    (key) => !(LISTING_FIELDS as readonly string[]).includes(key),
  );
  if (unknownField !== undefined) {
    throw new Error(`The listing has an unknown field "${unknownField}"`);
  }
  const description = requiredText(record, "description");
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    throw new Error(
      `The listing's "description" has ${description.length} characters, more than ${MAX_DESCRIPTION_LENGTH}`,
    );
  }
  const url = optionalText(record, "url");
  if (url !== undefined) {
    requireHttpsAddress("url", url);
    if (!url.endsWith("/")) throw new Error(`The listing's "url" must end in "/"`);
  }
  const docsUrl = requiredText(record, "docsUrl");
  requireHttpsAddress("docsUrl", docsUrl);
  const image = optionalText(record, "image");
  if (image !== undefined && url === undefined) {
    throw new Error(`The listing's "image" needs a "url" to be served from`);
  }
  return {
    name: requiredText(record, "name"),
    claim: requiredText(record, "claim"),
    description,
    keywords: requiredTexts(record, "keywords"),
    ...(url === undefined ? {} : { url }),
    docsUrl,
    ...(image === undefined ? {} : { image }),
  };
}

function requiredText(record: Record<string, unknown>, field: string): string {
  const value = record[field];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`The listing's "${field}" must be a non-empty text`);
  }
  return value;
}

function optionalText(record: Record<string, unknown>, field: string): string | undefined {
  return record[field] === undefined ? undefined : requiredText(record, field);
}

function requiredTexts(record: Record<string, unknown>, field: string): readonly string[] {
  const value = record[field];
  const isTextList =
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => typeof item === "string" && item.trim() !== "");
  if (!isTextList) throw new Error(`The listing's "${field}" must be a list of non-empty texts`);
  return [...(value as string[])];
}

function requireHttpsAddress(field: string, value: string): void {
  if (!/^https:\/\/[^\s/]+(\/\S*)?$/.test(value)) {
    throw new Error(`The listing's "${field}" must be an https address`);
  }
}

/** The listing's image as link previews load it; `undefined` without image or address. */
export function listingImageUrl(listing: WebListing): string | undefined {
  if (listing.image === undefined || listing.url === undefined) return undefined;
  return `${listing.url}${LISTING_IMAGE_FILE}`;
}

/**
 * The `<head>` markup of the listing, as one string for a Vite `transformIndexHtml` hook:
 * description, canonical link, Open Graph and Twitter tags and `SoftwareApplication` JSON-LD.
 * Without `url` the canonical link, `og:url` and the image stay out.
 */
export function webListingMarkup(listing: WebListing): string {
  const imageUrl = listingImageUrl(listing);
  const meta = (attribute: "name" | "property", key: string, content: string): string =>
    `<meta ${attribute}="${key}" content="${escapeHtml(content)}">`;
  return [
    meta("name", "description", listing.description),
    listing.url && `<link rel="canonical" href="${escapeHtml(listing.url)}">`,
    meta("property", "og:type", "website"),
    meta("property", "og:site_name", "Miragon"),
    meta("property", "og:title", listing.name),
    meta("property", "og:description", listing.description),
    listing.url && meta("property", "og:url", listing.url),
    imageUrl && meta("property", "og:image", imageUrl),
    meta("name", "twitter:card", imageUrl ? "summary_large_image" : "summary"),
    meta("name", "twitter:title", listing.name),
    meta("name", "twitter:description", listing.description),
    imageUrl && meta("name", "twitter:image", imageUrl),
    `<script type="application/ld+json">${jsonForScript(softwareApplication(listing))}</script>`,
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n");
}

/** The listing as schema.org `SoftwareApplication`, the JSON-LD of the web app's head. */
export function softwareApplication(listing: WebListing): Record<string, unknown> {
  const imageUrl = listingImageUrl(listing);
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: listing.name,
    description: listing.description,
    ...(listing.url === undefined ? {} : { url: listing.url }),
    ...(imageUrl === undefined ? {} : { image: imageUrl }),
    applicationCategory: "DesignApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires JavaScript.",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
    license: "https://opensource.org/licenses/MIT",
    keywords: listing.keywords.join(", "),
    softwareHelp: { "@type": "CreativeWork", url: listing.docsUrl },
    publisher: { "@type": "Organization", name: "Miragon", url: "https://www.miragon.io/" },
  };
}

/** `robots.txt`: everything may be crawled; with `url` it names the sitemap. */
export function robotsTxt(listing: WebListing): string {
  const lines = ["User-agent: *", "Allow: /"];
  if (listing.url !== undefined) lines.push("", `Sitemap: ${listing.url}sitemap.xml`);
  return `${lines.join("\n")}\n`;
}

/** `sitemap.xml` with the app's one page; `undefined` without `url`. */
export function sitemapXml(listing: WebListing): string | undefined {
  if (listing.url === undefined) return undefined;
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    `  <url><loc>${escapeHtml(listing.url)}</loc></url>`,
    `</urlset>`,
    "",
  ].join("\n");
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// The JSON sits inside a <script> element: "<" never appears literally, so no value ends it.
function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
