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
import tokens from "../../packages/renderer/src/theme/cd-tokens.generated.json" with { type: "json" };
import workspace from "../../package.json" with { type: "json" };
import { START_SCREEN, STORED_DOCUMENT_KEYS } from "./src/start-screen.ts";
// The renderer's DOM-free module, not its entry: the config runs in Node, before any build.
import { EVENT_STORMING_THEMES } from "../../packages/renderer/src/theme/themes.ts";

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
  themes: EVENT_STORMING_THEMES,
  themeColors: { light: tokens.fest["--cd-blau"], dark: tokens.dunkel["--cd-ui-grund"] },
};

/**
 * The web app's mode before the first paint (guide §13.3): a light-only board writes
 * `data-cd-theme="light"` statically in index.html, one theme-color and the contrast line of the
 * guide's script. With the joint dark-mode release EVENT_STORMING_THEMES gains "dark" and the
 * same call writes the whole script with both theme-colors (index.html then says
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
        find: "@miragon/event-storming-renderer/assets/event-storming.css",
        replacement: r("../../packages/renderer/src/assets/event-storming.css"),
      },
      {
        find: "@miragon/event-storming-renderer",
        replacement: r("../../packages/renderer/src/index.ts"),
      },
      {
        find: "@miragon/event-storming-schema-model",
        replacement: r("../../packages/schema-model/src/index.ts"),
      },
      { find: "@miragon/event-storming-dsl", replacement: r("../../packages/dsl/src/index.ts") },
      {
        find: "@miragon/event-storming-transforms",
        replacement: r("../../packages/transforms/src/index.ts"),
      },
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
