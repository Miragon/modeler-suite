import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  WebListingSite,
  LISTING_MARKER,
  START_MARKER,
  geistFontUrl,
  parseWebListing,
  webHeadMarkup,
  webStartMarkup,
} from '@miragon/modeler-shell/core';
import { defineConfig, type Plugin } from 'vite';
import tokens from '../../packages/renderer/src/theme/cd-tokens.generated.json' with { type: 'json' };
import workspace from '../../package.json' with { type: 'json' };
import { START_SCREEN, STORED_DOCUMENT_KEYS } from './src/start-screen.ts';
import { THEMES } from '../../packages/dsl/src/notation/themes.ts';

const fromRoot = (path: string): string => resolve(import.meta.dirname, '../..', path);

const modeOptions = {
  themes: THEMES,
  themeColors: { light: tokens.fest['--cd-blau'], dark: tokens.dunkel['--cd-ui-grund'] },
};

/**
 * The mode before the first paint (guide §13.3): a light-only modeler keeps `data-cd-theme="light"`
 * static in index.html and gets one theme-color and the contrast line; with "dark" in THEMES the
 * same call writes the whole mode script.
 */
const modeMarkup = (): Plugin => ({
  name: 'miragon-mode',
  transformIndexHtml: (html) => html.replace('<!-- miragon-mode -->', webHeadMarkup(modeOptions)),
});

/**
 * What search engines and link previews read, from the listing (`modelerSuite.listing` of the root
 * package.json): the head's description, Open Graph tags and JSON-LD in the place of the marker,
 * the start screen as static HTML in #app, and with the build robots.txt, sitemap.xml (once the
 * listing has a `url`) and the 404 page. A listing with an `image` also needs that file copied as
 * LISTING_IMAGE_FILE.
 */
const listing = parseWebListing(workspace.modelerSuite.listing);
const listingFiles = (): Plugin => ({
  name: 'miragon-listing',
  transformIndexHtml: (html) =>
    html.replace(LISTING_MARKER, WebListingSite.of(listing).headMarkup()).replace(
      START_MARKER,
      webStartMarkup({
        ...START_SCREEN,
        komet: '/miragon-komet-blau.svg',
        showExample: true,
        dropZone: true,
        // The shell's web app opens a file with Cmd/Ctrl+O.
        openFile: { shortcut: true },
        storedDocumentKeys: STORED_DOCUMENT_KEYS,
      }),
    ),
  generateBundle(_options, bundle) {
    const notFound = {
      ...modeOptions,
      tokensCss: readFileSync(
        fromRoot('packages/renderer/src/theme/cd-tokens.generated.css'),
        'utf8',
      ),
      komet: '/miragon-komet-blau.svg',
      font: geistFontUrl(Object.keys(bundle)),
    };
    for (const [fileName, source] of Object.entries(WebListingSite.of(listing).files(notFound))) {
      this.emitFile({ type: 'asset', fileName, source });
    }
  },
});

// The workspace packages from source: the dev server and e2e run without a prior build.
export default defineConfig({
  resolve: {
    alias: [
      {
        find: '@miragon/__NOTATION__-renderer/assets/__NOTATION__.css',
        replacement: fromRoot('packages/renderer/src/assets/__NOTATION__.css'),
      },
      {
        find: '@miragon/__NOTATION__-renderer',
        replacement: fromRoot('packages/renderer/src/index.ts'),
      },
      {
        find: '@miragon/__NOTATION__-schema-model',
        replacement: fromRoot('packages/schema-model/src/index.ts'),
      },
      // Before the package's own name: an alias of a name also catches its subpaths.
      {
        find: '@miragon/__NOTATION__-dsl/notation',
        replacement: fromRoot('packages/dsl/src/notation/index.ts'),
      },
      { find: '@miragon/__NOTATION__-dsl', replacement: fromRoot('packages/dsl/src/index.ts') },
    ],
  },
  plugins: [modeMarkup(), listingFiles()],
  server: { port: 5180, strictPort: true, allowedHosts: ['.localhost'] },
  build: {
    target: 'es2022',
    sourcemap: true,
    // The shell inlines Lucide icon geometry (ISC, partly Feather, MIT) under a legal comment that
    // the bundle must keep.
    rolldownOptions: { output: { comments: { legal: true } } },
  },
});
