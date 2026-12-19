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
import { defineConfig, type Plugin } from "vite";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import tokens from "@miragon/domain-storytelling-renderer/theme/cd-tokens.generated.json" with { type: "json" };
import workspace from "@miragon/domain-storytelling-modeler-workspace/package.json" with { type: "json" };

// The web app bundles the @miragon/domain-storytelling-* packages from their source, which is all
// they ship: no build of them comes first. The specific subpaths come before the package alias.
const r = (p: string): string => resolve(import.meta.dirname, p);

const resolvePackageFile = createRequire(import.meta.url).resolve;
const TOKENS_CSS = resolvePackageFile(
  "@miragon/domain-storytelling-renderer/theme/cd-tokens.generated.css",
);
/** The modeler's folder, where the listing's image path starts. */
const MODELER_FOLDER = dirname(
  resolvePackageFile("@miragon/domain-storytelling-modeler-workspace/package.json"),
);
const modeOptions = {
  themes: domainStorytellingNotation.themes,
  themeColors: { light: tokens.fest["--cd-blau"], dark: tokens.dunkel["--cd-ui-grund"] },
};

/**
 * The web app's mode before the first paint (guide §13.3): a light-only diagram writes
 * `data-cd-theme="light"` statically in index.html, one theme-color and the contrast line of the
 * guide's script.
 */
const modeMarkup = (): Plugin => ({
  name: "miragon-mode",
  transformIndexHtml: (html) => html.replace("<!-- miragon-mode -->", webHeadMarkup(modeOptions)),
});

/**
 * What search engines and link previews read, from the modeler's listing (`modelerSuite.listing` of
 * its package.json, whose `license` names the GPL in the JSON-LD): the head's description, Open
 * Graph tags and JSON-LD in the place of the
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
  dropHint: "Or drop an .egn file here",
};

/**
 * Where the app keeps a document it restores over the start screen (src/storage.ts): a stored one
 * hides the static card before the first paint, as a document in the address does.
 */
const STORED_DOCUMENT_KEYS = ["domain-storytelling-modeler.document"];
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
        storedDocumentKeys: STORED_DOCUMENT_KEYS,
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

/**
 * The page bundles egon-core (GPL-3.0-or-later), so the licence text and the notices of every work
 * the page carries ship beside it, as the bundle's legal comment says: THIRD_PARTY_NOTICES.md,
 * which `npm run notices -w apps/webapp` writes from the page's module graph (egon-core's runtime
 * dependencies, egon-core's own notices and the bpmn icon font its stylesheet inlines).
 */
const THIRD_PARTY_NOTICES = r("THIRD_PARTY_NOTICES.md");
const licenceFiles = (): Plugin => ({
  name: "domain-storytelling-licence",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "LICENSE.txt",
      source: readFileSync(resolve(MODELER_FOLDER, "LICENSE")),
    });
    this.emitFile({
      type: "asset",
      fileName: "THIRD_PARTY_NOTICES.txt",
      source: readFileSync(THIRD_PARTY_NOTICES),
    });
  },
});

export default defineConfig({
  define: { __START_SCREEN__: JSON.stringify(START_SCREEN) },
  resolve: {
    alias: [
      {
        find: "@miragon/domain-storytelling-renderer/style.css",
        replacement: r("../../packages/renderer/src/style/domain-storytelling.css"),
      },
      {
        find: "@miragon/domain-storytelling-renderer",
        replacement: r("../../packages/renderer/src/index.ts"),
      },
      {
        find: "@miragon/domain-storytelling-schema-model/notation",
        replacement: r("../../packages/schema-model/src/notation/index.ts"),
      },
      {
        find: "@miragon/domain-storytelling-schema-model",
        replacement: r("../../packages/schema-model/src/index.ts"),
      },
    ],
  },
  plugins: [modeMarkup(), listingFiles(), licenceFiles()],
  server: { port: 5185, strictPort: true },
  build: {
    target: "es2022",
    sourcemap: true,
    // The shell inlines Lucide's icon geometry (ISC, partly Feather, MIT) and names both licences
    // in a legal comment, and the app names egon-core's GPL in one: the bundle keeps them.
    rolldownOptions: { output: { comments: { legal: true } } },
  },
});
