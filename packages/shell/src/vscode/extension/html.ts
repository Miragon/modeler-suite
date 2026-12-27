import { type Appearance } from "../../core/index.js";
import { ShellAppearance } from "../../core/index.js";

export interface WebviewHtmlOptions {
  /** `webview.cspSource` */
  cspSource: string;
  /** The bundle, `webview.asWebviewUri(…).toString()`. */
  scriptUri: string;
  /** Stylesheets in load order (token CSS first, see API.md). */
  styleUris?: readonly string[] | undefined;
  /** `<title>` */
  title: string;
  /** The tool's UI language for `<html lang>`; English modelers pass `"en"`. */
  lang: string;
  /** Resolved appearance (`currentAppearance`), written before the first paint. */
  appearance: Appearance;
  /**
   * Markup inside `<body>` before the script; default `<div id="app"></div>`. Inserted as is, so
   * it is the extension's own markup: never interpolate document content or other untrusted text.
   */
  body?: string | undefined;
  /** Script nonce; default `createNonce()`. */
  nonce?: string | undefined;
  /**
   * Allow inline styles (`style-src … 'unsafe-inline'`), default `true`: renderers write `style`
   * attributes into markup (palette entries, SVG strings). The shell and diagram-js themselves
   * only style through the CSSOM and run without it; pass `false` once the renderer does too.
   */
  inlineStyles?: boolean | undefined;
}

const NONCE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const NONCE_LENGTH = 32;
/** Bytes at or above this limit are rejected, so every character is equally likely. */
const UNBIASED_BYTE_LIMIT = 256 - (256 % NONCE_ALPHABET.length);
/** The `base64-value` of a CSP `nonce-source`. */
const CSP_NONCE = /^[A-Za-z0-9+/_-]+={0,2}$/;
/**
 * Ends a directive (`;`) or a policy (`,`): a source with one would add directives of its own, and
 * a `script-src` it adds before the nonce'd one wins.
 */
const CSP_SEPARATOR = /[;,]/;

const DEFAULT_BODY = '<div id="app"></div>';

/** 32 characters `[A-Za-z0-9]` from `crypto.getRandomValues`. */
export function createNonce(): string {
  let nonce = "";
  while (nonce.length < NONCE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(NONCE_LENGTH))) {
      if (byte < UNBIASED_BYTE_LIMIT && nonce.length < NONCE_LENGTH) {
        nonce += NONCE_ALPHABET.charAt(byte % NONCE_ALPHABET.length);
      }
    }
  }
  return nonce;
}

/**
 * The webview document: `<html lang class="cd-shell-document" data-cd-theme [data-cd-kontrast]>`,
 * the CSP (`default-src 'none'`, `img-src <cspSource> data: blob:`, `style-src <cspSource>` plus
 * `'unsafe-inline'` unless `inlineStyles: false`, `font-src <cspSource> data:`,
 * `script-src 'nonce-…'`), the stylesheets, `body` and the nonce'd script. Attribute values and the
 * title are escaped; `body` is markup and is not. Throws for a `nonce` that is not a CSP base64
 * value and for a `cspSource` with a `;` or `,`.
 */
export function renderWebviewHtml(options: WebviewHtmlOptions): string {
  return new WebviewHtml(options).render();
}

/**
 * A webview's HTML page, written from its options.
 */
class WebviewHtml {
  constructor(private readonly options: WebviewHtmlOptions) {}

  render(): string {
    const options = this.options;
    const nonce = options.nonce ?? createNonce();
    if (!CSP_NONCE.test(nonce)) {
      throw new Error(`@miragon/modeler-shell: renderWebviewHtml got an invalid nonce "${nonce}"`);
    }
    if (CSP_SEPARATOR.test(options.cspSource)) {
      throw new Error(
        `@miragon/modeler-shell: renderWebviewHtml got an invalid cspSource "${options.cspSource}"`,
      );
    }
    const appearance = ShellAppearance.of(options.appearance).attributes();
    const kontrast = appearance["data-cd-kontrast"];
    const htmlAttributes = [
      WebviewHtml.#attribute("lang", options.lang),
      WebviewHtml.#attribute("class", "cd-shell-document"),
      WebviewHtml.#attribute("data-cd-theme", appearance["data-cd-theme"]),
      ...(kontrast ? [WebviewHtml.#attribute("data-cd-kontrast", kontrast)] : []),
    ].join(" ");
    const stylesheets = (options.styleUris ?? []).map(
      (uri) =>
        `\n    <link ${WebviewHtml.#attribute("rel", "stylesheet")} ${WebviewHtml.#attribute("href", uri)} />`,
    );

    return `<!doctype html>
<html ${htmlAttributes}>
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" ${WebviewHtml.#attribute("content", this.#contentSecurityPolicy(nonce))} />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />${stylesheets.join("")}
    <title>${WebviewHtml.#escapeHtml(options.title)}</title>
  </head>
  <body>
    ${options.body ?? DEFAULT_BODY}
    <script ${WebviewHtml.#attribute("nonce", nonce)} ${WebviewHtml.#attribute("src", options.scriptUri)}></script>
  </body>
</html>
`;
  }

  #contentSecurityPolicy(nonce: string): string {
    const { cspSource, inlineStyles } = this.options;
    return [
      "default-src 'none'",
      `img-src ${cspSource} data: blob:`,
      inlineStyles !== false ? `style-src ${cspSource} 'unsafe-inline'` : `style-src ${cspSource}`,
      `font-src ${cspSource} data:`,
      `script-src 'nonce-${nonce}'`,
    ].join("; ");
  }

  static #escapeHtml(value: string): string {
    return value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  static #attribute(name: string, value: string): string {
    return `${name}="${WebviewHtml.#escapeHtml(value)}"`;
  }
}
