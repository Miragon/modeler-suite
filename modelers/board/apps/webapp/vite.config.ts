import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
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
import { sourceAliases } from "board-suite-editors/build/aliases.mjs";
import { cssBaseAliases } from "board-suite-editors/build/css-base.mjs";
import { bpmnSheetScopeVite } from "board-suite-editors/build/css-scope.mjs";
import { noticesPlugin } from "board-suite-editors/build/notices-build.mjs";
import { prebundle } from "board-suite-editors/build/prebundle.mjs";
import { defineConfig, type Plugin } from "vite";
import tokens from "@miragon/board-renderer/theme/cd-tokens.generated.json" with { type: "json" };
import workspace from "@miragon/board-modeler-workspace/package.json" with { type: "json" };
import { START_SCREEN, STORED_DOCUMENT_KEYS } from "./src/start-screen.ts";

const TOKENS_CSS = createRequire(import.meta.url).resolve(
  "@miragon/board-renderer/theme/cd-tokens.generated.css",
);
const modeOptions = {
  themes: ["light"] as const,
  themeColors: { light: tokens.fest["--cd-blau"], dark: tokens.dunkel["--cd-ui-grund"] },
};

/**
 * The page's mode before the first paint (guide §13.3). The board draws light only: index.html
 * says `data-cd-theme="light"` itself, and this writes the one theme-color and the contrast line
 * of the guide's script in the place of the marker.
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
const listingFiles = (): Plugin => ({
  name: "miragon-listing",
  transformIndexHtml: (html) =>
    html.replace(LISTING_MARKER, WebListingSite.of(listing).headMarkup()).replace(
      START_MARKER,
      webStartMarkup({
        ...START_SCREEN,
        komet: "/miragon-komet-blau.svg",
        showExample: true,
        dropZone: false,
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
      const source = readFileSync(new URL(`../../${listing.image}`, import.meta.url));
      this.emitFile({ type: "asset", fileName: LISTING_IMAGE_FILE, source });
    }
  },
});

export default defineConfig({
  // Every package of the suite from its source, so that no modeler is built first, and the base
  // every renderer sheet brings along emptied there: the page loads it once
  // (board-suite-editors/base), before any of them.
  resolve: { alias: [...cssBaseAliases, ...sourceAliases] },
  // A production build writes its third-party notices from what it bundled and fails when they are
  // not whole; the check reads the source maps for what is in the build.
  // The BPMN modeler's sheet is held to its editors (`css-scope.mjs`).
  plugins: [
    modeMarkup(),
    listingFiles(),
    bpmnSheetScopeVite,
    noticesPlugin({ product: "The Modeler Board web app" }),
  ],
  // A notation loads when a node first shows it. What its renderer imports is bundled up front:
  // met only then, the dev server would bundle it and reload the page under an open board.
  optimizeDeps: { include: prebundle },
  server: { port: 5184, strictPort: true },
  build: {
    target: "es2022",
    sourcemap: true,
    // The board's icons are Lucide's (ISC), and the shell and the renderers inline Lucide
    // geometry under a legal comment of their own; the bundle keeps them, as their notices ask.
    rolldownOptions: { output: { comments: { legal: true } } },
  },
});
