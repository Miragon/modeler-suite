import { documentMode, webHeadMarkup, type WebModeScriptOptions } from "../feedback/appearance.js";
import { escapeHtml, type WebListing } from "./listing.js";

export interface NotFoundPageOptions extends WebModeScriptOptions {
  /**
   * The vendored `cd-tokens.generated.css`, inlined: the page stands alone, it cannot reach the
   * app's bundled stylesheet, whose name changes with every build.
   */
  tokensCss: string;
  /** The address of the official Miragon icon (Komet on blue), as the start screen shows it. */
  komet: string;
  /**
   * The address of the build's Geist file for Latin (`geistFontUrl`); without it the page writes
   * in the system sans.
   */
  font?: string | undefined;
}

/**
 * The address of the Geist file for Latin among the build's file names (Vite's
 * `assets/geist-latin-wght-normal-<hash>.woff2`), for `NotFoundPageOptions.font`.
 */
export function geistFontUrl(fileNames: readonly string[]): string | undefined {
  const file = fileNames.find((name) => /(^|\/)geist-latin-wght-normal[-.][^/]*woff2$/.test(name));
  return file === undefined ? undefined : `/${file}`;
}

/**
 * The web app's `404.html`: a static page in the start screen's card (guide §8). The Komet, the
 * heading "Nothing here", the listing's claim as the way back ("…: the modeler runs right in your
 * browser."), a primary link "Start a diagram" to `/` and a ghost link to the docs. It carries the
 * mode markup of `webHeadMarkup`, so it shows the mode the app would, writes in Geist when the
 * build hands its file, reads only the `--cd-ui-*` roles (and guide §8's fixed fill of the primary
 * button) and asks search engines not to index it. Every address is absolute: Netlify serves it at
 * any unknown path.
 */
export function webNotFoundPage(listing: WebListing, options: NotFoundPageOptions): string {
  const theme = documentMode("system", options.themes, options.themeColors).theme;
  const claim = listing.claim.trim().replace(/[.!]$/, "");
  const fontFace = options.font
    ? `@font-face { font-family: "Geist Variable"; font-style: normal; font-weight: 100 900; font-display: swap; src: url("${escapeHtml(options.font)}") format("woff2"); }`
    : "";
  return `<!doctype html>
<html lang="en" data-cd-theme="${theme}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
${webHeadMarkup(options)}
<title>Page not found · ${escapeHtml(listing.name)}</title>
<style>
${fontFace}
${options.tokensCss}
${NOT_FOUND_CSS}
</style>
</head>
<body>
<main class="not-found" aria-labelledby="not-found-title">
<img class="not-found-mark" src="${escapeHtml(options.komet)}" width="64" height="64" alt="">
<h1 class="not-found-title" id="not-found-title">Nothing here</h1>
<p class="not-found-text">${escapeHtml(claim)}: the modeler runs right in your browser.</p>
<div class="not-found-actions">
<a class="not-found-button" data-variant="primary" href="/">Start a diagram</a>
<a class="not-found-button" data-variant="ghost" href="${escapeHtml(listing.docsUrl)}">Read the docs</a>
</div>
</main>
</body>
</html>
`;
}

// The start screen's card (guide §8) and buttons (guide §8, the shell's buttons.css) on the page's
// ground; colours only from the roles, the primary fill --cd-blau with --cd-weiss text.
const NOT_FOUND_CSS = `
html, body { height: 100%; margin: 0; }
body {
  display: grid;
  place-items: center;
  color: var(--cd-ui-text);
  font-family: "Geist Variable", "Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  background: var(--cd-ui-grund);
  -webkit-font-smoothing: antialiased;
}
.not-found {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  width: min(400px, 100% - 24px);
  padding: 32px 40px;
  text-align: center;
  background: var(--cd-ui-flaeche-hoch);
  border: 1px solid var(--cd-ui-linie);
  border-radius: var(--cd-radius-lg);
  box-shadow: var(--cd-shadow-2);
}
.not-found-mark { display: block; width: 64px; height: 64px; }
.not-found-title { margin: 0; font-size: 21px; font-weight: 600; line-height: 1.3; }
.not-found-text { margin: 0; color: var(--cd-ui-text-leise); font-size: 16px; line-height: 1.6; }
.not-found-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.not-found-button {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 0 16px;
  color: var(--cd-ui-text);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  border: 1px solid transparent;
  border-radius: var(--cd-radius-md);
}
.not-found-button[data-variant="primary"] {
  color: var(--cd-weiss);
  background: var(--cd-blau);
  box-shadow: var(--cd-shadow-1);
}
.not-found-button[data-variant="primary"]:is(:hover, :active) {
  background: var(--cd-blau-link);
  box-shadow: var(--cd-shadow-2);
}
.not-found-button[data-variant="ghost"]:is(:hover, :active) { background: var(--cd-ui-hover); }
.not-found-button:focus-visible { outline: 2px solid var(--cd-ui-fokus); outline-offset: 2px; }
`;
