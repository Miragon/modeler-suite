import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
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
import { businessModelCanvasNotation } from "@miragon/business-model-canvas-dsl/notation";
import { defineConfig, type Plugin } from "vite";
import tokens from "@miragon/business-model-canvas-renderer/theme/cd-tokens.generated.json" with { type: "json" };
import workspace from "@miragon/business-model-canvas-modeler-workspace/package.json" with { type: "json" };

// The web app bundles the @miragon/business-model-canvas-* packages from their source, which is
// all they publish: no build of them comes first. The config loads through Vite's module runner
// (`--configLoader runner`), which reads that source too.
const r = (p: string): string => resolve(import.meta.dirname, p);

const resolvePackageFile = createRequire(import.meta.url).resolve;
const TOKENS_CSS = resolvePackageFile(
  "@miragon/business-model-canvas-renderer/theme/cd-tokens.generated.css",
);
/** The modeler's folder, where the listing's image path starts. */
const MODELER_FOLDER = dirname(
  resolvePackageFile("@miragon/business-model-canvas-modeler-workspace/package.json"),
);
/** Where the app keeps the open canvas; a kept one hides the static card before the first paint. */
const STORED_DOCUMENT_KEY = "business-model-canvas-modeler.document";
const modeOptions = {
  themes: businessModelCanvasNotation.themes,
  themeColors: { light: tokens.fest["--cd-blau"], dark: tokens.dunkel["--cd-ui-grund"] },
};

/**
 * The web app's mode before the first paint (guide §13.3): a light-only diagram writes
 * `data-cd-theme="light"` statically in index.html, one theme-color and the contrast line of the
 * guide's script. With the joint dark-mode release the notation's themes gain "dark"
 * and the same call writes the whole script with both theme-colors (index.html then says
 * `data-cd-theme="system"`).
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
  komet: "/miragon-komet-blau.svg",
  dropHint: "Or drop a .bmc file here",
};
const listingFiles = (): Plugin => ({
  name: "miragon-listing",
  transformIndexHtml: (html) =>
    html.replace(LISTING_MARKER, WebListingSite.of(listing).headMarkup()).replace(
      START_MARKER,
      webStartMarkup({
        ...START_SCREEN,
        showExample: true,
        dropZone: true,
        openFile: { shortcut: true },
        storedDocumentKeys: [STORED_DOCUMENT_KEY],
      }),
    ),
  generateBundle(_options, bundle) {
    const notFound = {
      ...modeOptions,
      tokensCss: readFileSync(TOKENS_CSS, "utf8"),
      komet: START_SCREEN.komet,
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

export default defineConfig({
  define: {
    __START_SCREEN__: JSON.stringify(START_SCREEN),
    __STORED_DOCUMENT_KEY__: JSON.stringify(STORED_DOCUMENT_KEY),
  },
  resolve: {
    alias: [
      // The stylesheet before the package: Rollup leaves out the barrel's own CSS import, since the
      // package marks only its CSS as having side effects.
      {
        find: "@miragon/business-model-canvas-renderer/assets/business-model-canvas.css",
        replacement: r("../../packages/renderer/src/assets/business-model-canvas.css"),
      },
      {
        find: "@miragon/business-model-canvas-renderer",
        replacement: r("../../packages/renderer/src/index.ts"),
      },
      {
        find: "@miragon/business-model-canvas-schema-model",
        replacement: r("../../packages/schema-model/src/index.ts"),
      },
      // The notation entry before the package, or the alias of the package would catch it.
      {
        find: "@miragon/business-model-canvas-dsl/notation",
        replacement: r("../../packages/dsl/src/notation/index.ts"),
      },
      {
        find: "@miragon/business-model-canvas-dsl",
        replacement: r("../../packages/dsl/src/index.ts"),
      },
    ],
  },
  plugins: [modeMarkup(), listingFiles()],
  server: { port: 5183, strictPort: true },
  build: {
    target: "es2022",
    sourcemap: true,
    // The shell and the renderer inline Lucide's icon geometry (ISC, partly Feather, MIT) and name
    // both licences in a legal comment; the bundle keeps it, as their notices ask.
    rolldownOptions: { output: { comments: { legal: true } } },
  },
});
