import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { readFileSync } from "node:fs";
import {
  WebListingSite,
  LISTING_IMAGE_FILE,
  geistFontUrl,
  LISTING_MARKER,
  START_MARKER,
  parseWebListing,
  webHeadMarkup,
  webStartMarkup,
} from "@miragon/modeler-shell/core";
import { defineConfig, type Plugin } from "vite";
import tokens from "@miragon/c4-renderer/theme/cd-tokens.generated.json" with { type: "json" };
import workspace from "@miragon/c4-modeler-workspace/package.json" with { type: "json" };
import { c4Notation } from "@miragon/c4-dsl/notation";

const fromRoot = (path: string): string => resolve(import.meta.dirname, "../..", path);

const resolvePackageFile = createRequire(import.meta.url).resolve;
const TOKENS_CSS = resolvePackageFile("@miragon/c4-renderer/theme/cd-tokens.generated.css");
/** The modeler's folder, where the listing's image path starts. */
const MODELER_FOLDER = dirname(resolvePackageFile("@miragon/c4-modeler-workspace/package.json"));
const modeOptions = {
  themes: c4Notation.themes,
  themeColors: { light: tokens.fest["--cd-blau"], dark: tokens.dunkel["--cd-ui-grund"] },
};

/**
 * The mode before the first paint (guide §13.3): a light-only modeler keeps `data-cd-theme="light"`
 * static in index.html and gets one theme-color and the contrast line; with "dark" in THEMES the
 * same call writes the whole mode script.
 */
const modeMarkup = (): Plugin => ({
  name: "miragon-mode",
  transformIndexHtml: (html) => html.replace("<!-- miragon-mode -->", webHeadMarkup(modeOptions)),
});

/**
 * What search engines and link previews read, from the modeler's listing (`modelerSuite.listing` of
 * its package.json): the head's description, Open Graph tags and JSON-LD in the place of the
 * marker, the start screen as static HTML in #app, and with the build robots.txt, sitemap.xml, the
 * preview image and the 404 page.
 */
const listing = parseWebListing(workspace.modelerSuite.listing);

/**
 * The start screen's card: written into index.html before the script runs (webStartMarkup) and
 * defined for the app as `__START_SCREEN__`, the same texts, so the card stays in place when the
 * shell takes over. Its title is the listing's name, its help line the listing's claim.
 */
const START_SCREEN = {
  title: listing.name,
  text: listing.claim,
  dropHint: "Or drop a .c4, .dsl, or .txt file here",
};

/**
 * Where the app keeps a document it restores over the start screen (none): a stored one
 * hides the static card before the first paint, as a document in the address does.
 */
const STORED_DOCUMENT_KEYS: readonly string[] = [];
const listingFiles = (): Plugin => ({
  name: "miragon-listing",
  transformIndexHtml: (html) =>
    html.replace(LISTING_MARKER, WebListingSite.of(listing).headMarkup()).replace(
      START_MARKER,
      webStartMarkup({
        ...START_SCREEN,
        komet: "/miragon-komet-blau.svg",
        showExample: true,
        dropZone: true,
        openFile: { shortcut: true },
        storedDocumentKeys: STORED_DOCUMENT_KEYS,
      }),
    ),
  generateBundle(_options, bundle) {
    const notFound = {
      ...modeOptions,
      tokensCss: readFileSync(TOKENS_CSS, "utf8"),
      komet: "/miragon-komet-blau.svg",
      font: geistFontUrl(Object.keys(bundle)),
    };
    for (const [fileName, source] of Object.entries(WebListingSite.of(listing).files(notFound))) {
      this.emitFile({ type: "asset", fileName, source });
    }
    if (listing.image !== undefined) {
      const source = readFileSync(resolve(MODELER_FOLDER, listing.image));
      this.emitFile({ type: "asset", fileName: LISTING_IMAGE_FILE, source });
    }
  },
});

// The workspace packages from source: the dev server and e2e run without a prior build.
export default defineConfig({
  define: { __START_SCREEN__: JSON.stringify(START_SCREEN) },
  resolve: {
    alias: [
      {
        find: "@miragon/c4-renderer/assets/c4.css",
        replacement: fromRoot("packages/renderer/src/assets/c4.css"),
      },
      {
        find: "@miragon/c4-renderer",
        replacement: fromRoot("packages/renderer/src/index.ts"),
      },
      {
        find: "@miragon/c4-schema-model",
        replacement: fromRoot("packages/schema-model/src/index.ts"),
      },
      {
        find: "@miragon/c4-dsl/notation",
        replacement: fromRoot("packages/dsl/src/notation/index.ts"),
      },
      { find: "@miragon/c4-dsl", replacement: fromRoot("packages/dsl/src/index.ts") },
      { find: "@miragon/c4-layout", replacement: fromRoot("packages/layout/src/index.ts") },
    ],
  },
  plugins: [modeMarkup(), listingFiles()],
  server: { port: 5182, strictPort: true, allowedHosts: [".localhost"] },
  build: {
    target: "es2022",
    sourcemap: true,
    // The shell inlines Lucide icon geometry (ISC, partly Feather, MIT) under a legal comment that
    // the bundle must keep.
    rolldownOptions: { output: { comments: { legal: true } } },
  },
});
