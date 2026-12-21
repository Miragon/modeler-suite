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
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";
import tokens from "@miragon/event-storming-renderer/theme/cd-tokens.generated.json" with { type: "json" };
import workspace from "@miragon/event-storming-modeler-workspace/package.json" with { type: "json" };
import { defineConfig, type Plugin } from "vite";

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

const resolvePackageFile = createRequire(import.meta.url).resolve;
const TOKENS_CSS = resolvePackageFile(
  "@miragon/event-storming-renderer/theme/cd-tokens.generated.css",
);
/** The modeler's folder, where the listing's image path starts. */
const MODELER_FOLDER = dirname(
  resolvePackageFile("@miragon/event-storming-modeler-workspace/package.json"),
);
const modeOptions = {
  themes: eventStormingNotation.themes,
  themeColors: { light: tokens.fest["--cd-blau"], dark: tokens.dunkel["--cd-ui-grund"] },
};

/**
 * The web app's mode before the first paint (guide §13.3): a light-only board writes
 * `data-cd-theme="light"` statically in index.html, one theme-color and the contrast line of the
 * guide's script. With the joint dark-mode release the notation's themes gain "dark" and the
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

/**
 * The start screen's card: written into index.html before the script runs (webStartMarkup) and
 * defined for the app as `__START_SCREEN__`, the same texts, so the card stays in place when the
 * shell takes over. Its title is the listing's name, its help line the listing's claim.
 */
const START_SCREEN = {
  title: listing.name,
  text: listing.claim,
  komet: "/miragon-komet-blau.svg",
  // The same types the reject toast names (the accept list's extensions).
  dropHint: "Or drop a .storm, .json, or .txt file here",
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
  define: { __START_SCREEN__: JSON.stringify(START_SCREEN) },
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
      {
        find: "@miragon/event-storming-dsl/notation",
        replacement: r("../../packages/dsl/src/notation/index.ts"),
      },
      { find: "@miragon/event-storming-dsl", replacement: r("../../packages/dsl/src/index.ts") },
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
