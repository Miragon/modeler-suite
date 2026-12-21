const ALLOWED_SCHEMES: ReadonlySet<string> = new Set(["http:", "https:", "mailto:"]);

/** RFC 3986 scheme prefix; anything without one is a relative reference (e.g. `./other.wmap`). */
const SCHEME_PATTERN = /^([a-z][a-z0-9+.-]*):/i;

// Control characters (incl. tab and line breaks) — browsers drop them while parsing a URL, so
// `java\nscript:` would otherwise slip past the scheme check.
// oxlint-disable-next-line no-control-regex -- the control characters are what it finds
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;

/**
 * Diagram config `wardleyLinks`: the host's link handlers (viewer options `openRelativeLink`,
 * `openExternalLink` and `chooseLinkTarget`).
 */
export interface WardleyLinksConfig {
  openRelative?: ((address: string) => void) | undefined;
  openExternal?: ((address: string) => void) | undefined;
  chooseTarget?: (() => Promise<string | undefined>) | undefined;
}

/** An address a link may hold and open. */
export class LinkUrl {
  /**
   * The user or file input normalised into an address the OWM DSL can carry losslessly:
   * `url Name [address]` ends at `]`, and a line break would end the definition line.
   */
  readonly address: string;

  constructor(raw: string) {
    this.address = raw.replace(CONTROL_CHARACTERS, "").replace(/[[\]]/g, "").trim();
  }

  /**
   * Allowlist for addresses the modeler stores or opens: http(s), mailto, or a relative reference.
   * Shared maps arrive through URLs and files, so a `javascript:` or `data:` address must never reach
   * `window.open`.
   */
  get isAllowed(): boolean {
    const scheme = SCHEME_PATTERN.exec(this.address)?.[1];
    return scheme === undefined || ALLOWED_SCHEMES.has(`${scheme.toLowerCase()}:`);
  }

  /** The address if it is non-empty and allowed, otherwise `undefined`. */
  get safe(): string | undefined {
    return this.address && this.isAllowed ? this.address : undefined;
  }

  /**
   * Whether the address has no scheme, so it names a place relative to the map's file. Only the host
   * knows that file; the browser would resolve the address against the page.
   */
  static isRelative(url: string): boolean {
    return !SCHEME_PATTERN.test(url);
  }
}
