import { fileURLToPath, URL } from "node:url";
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
import { defineConfig, type Plugin } from "vite";
import tokens from "@miragon/team-topologies-renderer/theme/cd-tokens.generated.json" with { type: "json" };
import workspace from "@miragon/team-topologies-modeler-workspace/package.json" with { type: "json" };
import { STORED_DOCUMENT_KEYS } from "./src/start-screen.ts";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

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

const TOKENS_CSS = createRequire(import.meta.url).resolve(
  "@miragon/team-topologies-renderer/theme/cd-tokens.generated.css",
);

/**
 * The start screen's card, as the app hands it to mountShell (`__START_SCREEN__`) and as this
 * config writes it into index.html before the script runs (webStartMarkup): the same texts, so the
 * card stays in place when the shell takes over. Its help line is the listing's claim.
 */
const START_SCREEN = {
  // One line on the start card, as the other modelers' cards read.
  title: "Team Topologies Modeler",
  text: workspace.modelerSuite.listing.claim,
  // The same types the reject toast names (the accept list's extensions).
  dropHint: "Or drop a .tt, .ttm.json, or .json file here",
};
const modeOptions = {
  themes: teamTopologiesNotation.themes,
  themeColors: { light: tokens.fest["--cd-blau"], dark: tokens.dunkel["--cd-ui-grund"] },
};

/**
 * The web app's mode before the first paint (guide §13.3): a light-only diagram writes
 * `data-cd-theme="light"` statically in index.html, one theme-color and the contrast line of the
 * guide's script. With the joint dark-mode release the notation's themes gain
 * "dark" and the same call writes the whole script with both theme-colors (index.html then says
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
      const source = readFileSync(new URL(`../../${listing.image}`, import.meta.url));
      this.emitFile({ type: "asset", fileName: LISTING_IMAGE_FILE, source });
    }
  },
});

export default defineConfig({
  plugins: [modeMarkup(), listingFiles(), ...(portlessUrl ? [portlessBanner(portlessUrl)] : [])],
  base: "./",
  define: { __START_SCREEN__: JSON.stringify(START_SCREEN) },
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: [
      {
        find: "@miragon/team-topologies-renderer/assets/team-topologies.css",
        replacement: fromHere("../../packages/renderer/src/assets/team-topologies.css"),
      },
      {
        find: "@miragon/team-topologies-renderer/theme/cd-tokens.generated.json",
        replacement: fromHere("../../packages/renderer/src/theme/cd-tokens.generated.json"),
      },
      {
        find: "@miragon/team-topologies-renderer",
        replacement: fromHere("../../packages/renderer/src/index.ts"),
      },
      {
        find: "@miragon/team-topologies-schema-model/interactions",
        replacement: fromHere("../../packages/schema-model/src/interactions.ts"),
      },
      {
        find: "@miragon/team-topologies-schema-model/notation",
        replacement: fromHere("../../packages/schema-model/src/notation/index.ts"),
      },
      {
        find: "@miragon/team-topologies-schema-model",
        replacement: fromHere("../../packages/schema-model/src/index.ts"),
      },
      {
        find: "@miragon/team-topologies-ui/ui.css",
        replacement: fromHere("../../packages/ui/src/styles/ui.css"),
      },
      {
        find: "@miragon/team-topologies-ui",
        replacement: fromHere("../../packages/ui/src/index.ts"),
      },
    ],
  },
  // The ui package's inspector is React (its .tsx compiles with the automatic JSX runtime).
  oxc: { jsx: { runtime: "automatic" } },
  server: {
    port: 5181,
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
