import { NOT_FOUND_FILE } from "./build.js";
import { ListingMarkup, type WebListing } from "./listing.js";
import { NotFoundPage, type NotFoundPageOptions } from "./not-found-page.js";

/**
 * What a web app's build writes from its listing: the head markup, the `SoftwareApplication`
 * JSON-LD, `robots.txt`, `sitemap.xml` and the 404 page.
 */
export class WebListingSite {
  readonly #markup: ListingMarkup;

  private constructor(private readonly listing: WebListing) {
    this.#markup = new ListingMarkup(listing);
  }

  static of(listing: WebListing): WebListingSite {
    return new WebListingSite(listing);
  }

  /** The listing's image as link previews load it; `undefined` without image or address. */
  imageUrl(): string | undefined {
    return this.#markup.imageUrl();
  }

  /**
   * The `<head>` markup of the listing, as one string for a Vite `transformIndexHtml` hook:
   * description, canonical link, Open Graph and Twitter tags and `SoftwareApplication` JSON-LD.
   * Without `url` the canonical link, `og:url` and the image stay out.
   */
  headMarkup(): string {
    const listing = this.listing;
    const imageUrl = this.imageUrl();
    const meta = (attribute: "name" | "property", key: string, content: string): string =>
      `<meta ${attribute}="${key}" content="${ListingMarkup.escapeHtml(content)}">`;
    return [
      meta("name", "description", listing.description),
      listing.url && `<link rel="canonical" href="${ListingMarkup.escapeHtml(listing.url)}">`,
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
      `<script type="application/ld+json">${WebListingSite.jsonForScript(this.softwareApplication())}</script>`,
    ]
      .filter((line): line is string => Boolean(line))
      .join("\n");
  }

  /** The listing as schema.org `SoftwareApplication`, the JSON-LD of the web app's head. */
  softwareApplication(): Record<string, unknown> {
    return this.#markup.softwareApplication();
  }

  /** `robots.txt`: everything may be crawled; with `url` it names the sitemap. */
  robotsTxt(): string {
    const lines = ["User-agent: *", "Allow: /"];
    if (this.listing.url !== undefined) lines.push("", `Sitemap: ${this.listing.url}sitemap.xml`);
    return `${lines.join("\n")}\n`;
  }

  /** `sitemap.xml` with the app's one page; `undefined` without `url`. */
  sitemapXml(): string | undefined {
    if (this.listing.url === undefined) return undefined;
    return [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
      `  <url><loc>${ListingMarkup.escapeHtml(this.listing.url)}</loc></url>`,
      `</urlset>`,
      "",
    ].join("\n");
  }

  /**
   * The web app's `404.html`: a static page in the start screen's card (guide §8). The Komet, the
   * heading "Nothing here", the listing's claim as the way back ("…: the modeler runs right in your
   * browser."), a primary link "Start a diagram" to `/` and a ghost link to the docs. It carries
   * the mode markup of `webHeadMarkup`, so it shows the mode the app would, writes in Geist when the
   * build hands its file, reads only the `--cd-ui-*` roles (and guide §8's fixed fill of the
   * primary button) and asks search engines not to index it. Every address is absolute: Netlify
   * serves it at any unknown path.
   */
  notFoundPage(options: NotFoundPageOptions): string {
    return new NotFoundPage(this.listing, options).markup();
  }

  /**
   * The text files the web app's build writes beside `index.html`, by file name: `robots.txt`,
   * `sitemap.xml` when the listing has an address, and `404.html`. The listing's image is a file of
   * the modeler and stays with the build that copies it to `LISTING_IMAGE_FILE`.
   */
  files(notFound: NotFoundPageOptions): Readonly<Record<string, string>> {
    const sitemap = this.sitemapXml();
    return {
      "robots.txt": this.robotsTxt(),
      ...(sitemap === undefined ? {} : { "sitemap.xml": sitemap }),
      [NOT_FOUND_FILE]: this.notFoundPage(notFound),
    };
  }

  // The JSON sits inside a <script> element: "<" never appears literally, so no value ends it.
  private static jsonForScript(value: unknown): string {
    return JSON.stringify(value).replace(/</g, "\\u003c");
  }
}
