import { resolve } from "node:path";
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
import { wardleyNotation } from "@miragon/wardley-dsl/notation";
import tokens from "@miragon/wardley-renderer/theme/cd-tokens.generated.json" with { type: "json" };
import workspace from "@miragon/wardley-maps-modeler-workspace/package.json" with { type: "json" };
import { START_SCREEN, STORED_DOCUMENT_KEYS } from "./src/start-screen.ts";

const r = (p: string): string => resolve(import.meta.dirname, p);
const portlessUrl = process.env.PORTLESS_URL || undefined;

const portlessBanner = (url: string): Plugin => ({
  name: "portless-url-banner",
  configureServer(server) {
    const printUrls = server.printUrls.bind(server);
    server.printUrls = () => {
      printUrls();
      server.config.logger.info(
        `  \x1b[32m➜\x1b[0m  \x1b[1mPortless\x1b[0m: \x1b[36m${url}\x1b[0m`,
      );
    };
  },
});

const TOKENS_CSS = "../../packages/renderer/src/theme/cd-tokens.generated.css";
const modeOptions = {
  themes: wardleyNotation.themes,
  themeColors: { light: tokens.fest["--cd-blau"], dark: tokens.dunkel["--cd-ui-grund"] },
};

/**
 * The web app's mode before the first paint (guide §13.3): a light-only map writes
 * `data-cd-theme="light"` statically in index.html, one theme-color and the contrast line of the
 * guide's script. With the joint dark-mode release the notation's themes gain "dark" and the same call
 * writes the whole script with both theme-colors (index.html then says `data-cd-theme="system"`).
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
  resolve: {
    alias: [
      {
        find: "@miragon/wardley-renderer/assets/wardley.css",
        replacement: r("../../packages/renderer/src/assets/wardley.css"),
      },
      { find: "@miragon/wardley-renderer", replacement: r("../../packages/renderer/src/index.ts") },
      {
        find: "@miragon/wardley-schema-model",
        replacement: r("../../packages/schema-model/src/index.ts"),
      },
      {
        find: "@miragon/wardley-dsl/notation",
        replacement: r("../../packages/dsl/src/notation/index.ts"),
      },
      { find: "@miragon/wardley-dsl", replacement: r("../../packages/dsl/src/index.ts") },
    ],
  },
  plugins: [modeMarkup(), listingFiles(), ...(portlessUrl ? [portlessBanner(portlessUrl)] : [])],
  server: {
    port: 5180,
    strictPort: true,
    open: portlessUrl ?? false,
    allowedHosts: [".localhost"],
  },
  build: {
    target: "es2022",
    sourcemap: true,
    // The shell inlines Lucide's icon geometry (ISC, partly Feather, MIT) and names both licences
    // in a legal comment; the bundle carries it, as the shell's notices ask.
    rolldownOptions: { output: { comments: { legal: true } } },
  },
});
