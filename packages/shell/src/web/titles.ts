/**
 * The titles a document carries without naming anything: the one a new document gets and those a
 * notation writes for an untitled one. Such a document has no name in the tab or in a download.
 */
export class DocumentTitles {
  readonly #placeholders: ReadonlySet<string>;

  constructor(placeholders: readonly string[]) {
    this.#placeholders = new Set(placeholders.map((title) => title.trim().toLowerCase()));
  }

  /** The title as it names the document, or undefined for none or a placeholder. */
  name(title: string | undefined): string | undefined {
    const trimmed = title?.trim() ?? "";
    if (trimmed === "" || this.#placeholders.has(trimmed.toLowerCase())) return undefined;
    return trimmed;
  }
}

/**
 * The download names of a document a canvas leaves to the app (`WebCanvas.downloadName`): its title
 * as a slug, else the notation's own base.
 */
export class DownloadNames {
  readonly #titles: DocumentTitles;
  readonly #fallback: string;

  constructor(titles: DocumentTitles, fallback: string) {
    this.#titles = titles;
    this.#fallback = fallback;
  }

  /** `ending` follows the base as it is: ".png", "-transparent@4x.png". */
  of(title: string | undefined, ending: string): string {
    const name = this.#titles.name(title);
    return `${(name === undefined ? "" : DownloadNames.#slugOf(name)) || this.#fallback}${ending}`;
  }

  /** "Order Checkout" -> "order-checkout": ASCII, lower case, dashes, at most 60 characters. */
  static #slugOf(text: string): string {
    return text
      .replace(/ß/g, "ss")
      .normalize("NFKD")
      .replace(/\p{M}+/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 60)
      .replace(/^-+|-+$/g, "");
  }
}
