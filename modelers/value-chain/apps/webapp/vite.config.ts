import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import {
  LISTING_IMAGE_FILE,
  geistFontUrl,
  LISTING_MARKER,
  START_MARKER,
  parseWebListing,
  webHeadMarkup,
  webListingFiles,
  webListingMarkup,
  webStartMarkup,
} from "@miragon/modeler-shell/core";
import { defineConfig, type Plugin } from "vite";
import { VALUE_CHAIN_THEMES } from "../../packages/renderer/src/appearance/themes.ts";
import tokens from "../../packages/renderer/src/theme/cd-tokens.generated.json" with { type: "json" };
import workspace from "../../package.json" with { type: "json" };
import { START_SCREEN, STORED_DOCUMENT_KEYS } from "./src/start-screen.ts";

// The webapp bundles the @miragon/value-chain-* packages straight from SOURCE (like the
// tsconfig paths). This keeps the build self-contained: no prior lib build / no dist CSS
// filename needed. Ordering: the specific CSS subpath BEFORE the package alias.
const r = (p: string): string => resolve(import.meta.dirname, p);

const TOKENS_CSS = "../../packages/renderer/src/theme/cd-tokens.generated.css";
const modeOptions = {
  themes: VALUE_CHAIN_THEMES,
  themeColors: { light: tokens.fest["--cd-blau"], dark: tokens.dunkel["--cd-ui-grund"] },
};

/**
 * The web app's mode before the first paint (guide §13.3): a light-only diagram writes
 * `data-cd-theme="light"` statically in index.html, one theme-color and the contrast line of the
 * guide's script. With the joint dark-mode release the renderer's VALUE_CHAIN_THEMES gains "dark"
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
const listingFiles = (): Plugin => ({
  name: "miragon-listing",
  transformIndexHtml: (html) =>
    html.replace(LISTING_MARKER, webListingMarkup(listing)).replace(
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
      tokensCss: readFileSync(new URL(TOKENS_CSS, import.meta.url), "utf8"),
      komet: "/miragon-komet-blau.svg",
      font: geistFontUrl(Object.keys(bundle)),
    };
    for (const [fileName, source] of Object.entries(webListingFiles(listing, notFound))) {
      this.emitFile({ type: "asset", fileName, source });
    }
    if (listing.image !== undefined) {
      const source = readFileSync(new URL(`../../${listing.image}`, import.meta.url));
      this.emitFile({ type: "asset", fileName: LISTING_IMAGE_FILE, source });
    }
  },
});

export default defineConfig({
  resolve: {
    alias: [
      {
        find: "@miragon/value-chain-renderer/assets/value-chain.css",
        replacement: r("../../packages/renderer/src/assets/value-chain.css"),
      },
      {
        find: "@miragon/value-chain-renderer",
        replacement: r("../../packages/renderer/src/index.ts"),
      },
      {
        find: "@miragon/value-chain-schema-model",
        replacement: r("../../packages/schema-model/src/index.ts"),
      },
    ],
  },
  plugins: [modeMarkup(), listingFiles()],
  server: { port: 5181, strictPort: true },
  build: {
    target: "es2022",
    sourcemap: true,
    // The shell and the renderer inline Lucide's icon geometry (ISC, partly Feather, MIT) and name
    // both licences in a legal comment; the bundle keeps it, as their notices ask.
    rolldownOptions: { output: { comments: { legal: true } } },
  },
});
