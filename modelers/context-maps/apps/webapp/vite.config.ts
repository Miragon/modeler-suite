import { fileURLToPath, URL } from "node:url";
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
import tokens from "@miragon/context-maps-renderer/theme/cd-tokens.generated.json" with { type: "json" };
import workspace from "@miragon/context-maps-modeler-workspace/package.json" with { type: "json" };
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

const fromHere = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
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
  themes: contextMapsNotation.themes,
  themeColors: { light: tokens.fest["--cd-blau"], dark: tokens.dunkel["--cd-ui-grund"] },
};

/**
 * The web app's mode before the first paint (guide §13.3): a light-only map writes
 * `data-cd-theme="light"` statically in index.html, one theme-color and the contrast line of the
 * guide's script. With the joint dark-mode release the notation's themes gain "dark" and the same
 * call writes the whole script with both theme-colors (index.html then says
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
 * The start screen's card from the modeler's listing: the static HTML in #app and, defined for the
 * app as `__START_SCREEN__`, the same texts, so the card stays in place when the app mounts.
 */
const START_SCREEN = {
  title: listing.name,
  text: listing.claim,
  dropHint: "Or drop a .cm, .json, or .cml file here",
};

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
        storedDocumentKeys: [],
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
  define: { __START_SCREEN__: JSON.stringify(START_SCREEN) },
  plugins: [modeMarkup(), listingFiles(), ...(portlessUrl ? [portlessBanner(portlessUrl)] : [])],
  base: "./",
  resolve: {
    alias: [
      {
        find: "@miragon/context-maps-renderer/assets/context-maps.css",
        replacement: fromHere("../../packages/renderer/src/assets/context-maps.css"),
      },
      {
        find: "@miragon/context-maps-renderer",
        replacement: fromHere("../../packages/renderer/src/index.ts"),
      },
      {
        find: "@miragon/context-maps-cml",
        replacement: fromHere("../../packages/cml/src/index.ts"),
      },
      {
        find: "@miragon/context-maps-schema-model/notation",
        replacement: fromHere("../../packages/schema-model/src/notation/index.ts"),
      },
      {
        find: "@miragon/context-maps-schema-model",
        replacement: fromHere("../../packages/schema-model/src/index.ts"),
      },
    ],
  },
  // The @miragon/context-maps-* packages are consumed from SOURCE via the aliases above. Excluding
  // them from dep pre-bundling makes Vite treat their files as first-class source: edits are
  // watched and reload the page, so the running app never serves a stale, pre-bundled renderer.
  optimizeDeps: {
    exclude: [
      "@miragon/context-maps-renderer",
      "@miragon/context-maps-schema-model",
      "@miragon/context-maps-cml",
    ],
  },
  server: {
    port: 5181,
    strictPort: true,
    open: portlessUrl ?? false,
    allowedHosts: [".localhost"],
  },
  build: {
    target: "es2022",
    sourcemap: true,
    // The shell and the renderer inline Lucide's icon geometry (ISC, partly Feather, MIT), the
    // renderer also Material's star and hand (Apache-2.0), and name the licences in legal
    // comments; the bundle keeps them, as the licences ask.
    rolldownOptions: { output: { comments: { legal: true } } },
  },
});
