/**
 * What search engines and link previews learn about a web app: one listing per modeler, kept in
 * `modelerSuite.listing` of its `package.json`. The web app's Vite config reads it with
 * `parseWebListing` and writes the head, `robots.txt`, `sitemap.xml` and the 404 page from it with
 * `WebListingSite`.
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
  /**
   * The address of the app's licence text, which the JSON-LD names; without one
   * `DEFAULT_LICENSE_URL`, the MIT License the suite is under.
   */
  readonly license?: string;
}

/** The licence the JSON-LD names for a listing without `license`: the suite's MIT License. */
export const DEFAULT_LICENSE_URL = "https://opensource.org/licenses/MIT";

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
  "license",
] as const;

/**
 * The listing in `input`, checked: every text non-empty, the description within
 * `MAX_DESCRIPTION_LENGTH`, `url`, `docsUrl` and `license` absolute https addresses, `url` ending
 * in "/", `image` only with `url`, no unknown field. Throws an `Error` that names the field otherwise.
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
  const fields = new ListingRecord(record);
  const description = fields.requiredText("description");
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    throw new Error(
      `The listing's "description" has ${description.length} characters, more than ${MAX_DESCRIPTION_LENGTH}`,
    );
  }
  const url = fields.optionalText("url");
  if (url !== undefined) {
    ListingRecord.requireHttpsAddress("url", url);
    if (!url.endsWith("/")) throw new Error(`The listing's "url" must end in "/"`);
  }
  const docsUrl = fields.requiredText("docsUrl");
  ListingRecord.requireHttpsAddress("docsUrl", docsUrl);
  const image = fields.optionalText("image");
  if (image !== undefined && url === undefined) {
    throw new Error(`The listing's "image" needs a "url" to be served from`);
  }
  const license = fields.optionalText("license");
  if (license !== undefined) ListingRecord.requireHttpsAddress("license", license);
  return {
    name: fields.requiredText("name"),
    claim: fields.requiredText("claim"),
    description,
    keywords: fields.requiredTexts("keywords"),
    ...(url === undefined ? {} : { url }),
    docsUrl,
    ...(image === undefined ? {} : { image }),
    ...(license === undefined ? {} : { license }),
  };
}

/**
 * The fields of a listing file, each read as the text or list of texts it must be.
 */
class ListingRecord {
  constructor(private readonly record: Record<string, unknown>) {}

  requiredText(field: string): string {
    const value = this.record[field];
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(`The listing's "${field}" must be a non-empty text`);
    }
    return value;
  }

  optionalText(field: string): string | undefined {
    return this.record[field] === undefined ? undefined : this.requiredText(field);
  }

  requiredTexts(field: string): readonly string[] {
    const value = this.record[field];
    const isTextList =
      Array.isArray(value) &&
      value.length > 0 &&
      value.every((item) => typeof item === "string" && item.trim() !== "");
    if (!isTextList) throw new Error(`The listing's "${field}" must be a list of non-empty texts`);
    return [...(value as string[])];
  }

  static requireHttpsAddress(field: string, value: string): void {
    if (!/^https:\/\/[^\s/]+(\/\S*)?$/.test(value)) {
      throw new Error(`The listing's "${field}" must be an https address`);
    }
  }
}

/**
 * What a web listing writes into a page. Read it through `WebListingSite`; the docs site reads this
 * module from source, as it imports nothing.
 */
export class ListingMarkup {
  constructor(private readonly listing: WebListing) {}

  /** The listing's image as link previews load it; `undefined` without image or address. */
  imageUrl(): string | undefined {
    if (this.listing.image === undefined || this.listing.url === undefined) return undefined;
    return `${this.listing.url}${LISTING_IMAGE_FILE}`;
  }

  /** The listing as schema.org `SoftwareApplication`, the JSON-LD of the web app's head. */
  softwareApplication(): Record<string, unknown> {
    const listing = this.listing;
    const imageUrl = this.imageUrl();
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
      license: listing.license ?? DEFAULT_LICENSE_URL,
      keywords: listing.keywords.join(", "),
      softwareHelp: { "@type": "CreativeWork", url: listing.docsUrl },
      publisher: { "@type": "Organization", name: "Miragon", url: "https://www.miragon.io/" },
    };
  }

  static escapeHtml(value: string): string {
    return value
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
}
