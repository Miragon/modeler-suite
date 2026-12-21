import { readFileSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import { parseWebListing } from '@miragon/modeler-shell/core';
import { registerShellConformance, type ShellSkip } from '@miragon/modeler-shell/testing';
import { diagramNotation } from '@miragon/__NOTATION__-dsl/notation';
import { nodeLabelEditor } from './support/label-editor.js';
import { diagramShortcutsDialog } from './support/shortcuts-dialog.js';
import { openLinked, webApp } from './support/web-app.js';

/** The listing the web app's Vite config writes into the head, for the discoverability case. */
const listing = parseWebListing(
  JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).modelerSuite
    .listing,
);

/**
 * The shell's conformance kit against the real web app (the `web` host): geometry at three
 * sizes, ARIA and keys, keyboard creation from the palette, the label editor across the shell's
 * zoom, fit and refit, the light-only mode under any system setting, reduced motion, forced
 * colours, the canvas's overlay layers, the shell's shortcuts dialog with the renderer's groups,
 * the start screen, toasts, the problems list, the drop zone and a clean teardown. `documents`
 * adds the empty diagram after "New diagram" on the start screen: at 100 % with the empty-file
 * hint in the middle, gone with the first element (the `emptyFile` case), and the appearance case
 * runs on it too. The harness declares what the app does not have; every other skip fails the
 * suite.
 */
const describeSkips = (skips: readonly ShellSkip[]) =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join('; ');

/** The example with two lines the parser cannot read: two rows in the problems list. */
const DIAGRAM_WITH_FINDINGS = `${diagramNotation.exampleText}node broken [1, 2]\nnot a statement\n`;

/** The web host's empty document: the start screen of a fresh visit, then its "New diagram". */
async function openNewDiagram(page: Page): Promise<void> {
  await page.goto('about:blank');
  await page.goto('/');
  await webApp(page).waitUntilReady();
  await webApp(page).startNewDiagram();
}

test.describe('web app: shell conformance', () => {
  test.describe.configure({ timeout: 60_000 });

  registerShellConformance<Page>(
    {
      host: 'web',
      listing,
      themes: diagramNotation.themes,
      async open(page, { size, document: documentKey }) {
        await page.setViewportSize(size);
        if (documentKey === 'empty') await openNewDiagram(page);
        else await openLinked(page);
      },
      documents: ['empty'],
      destroy: (page) => webApp(page).destroy(),
      // No legend, no inspector; a failed import leaves the diagram as it was (no invalid-file
      // state); the parser's problems name lines, not elements (no row selects one).
      absent: ['legend', 'inspector', 'invalid', 'problemSelection'],
      show: {
        // A link to a diagram with findings: the import the user started reports them.
        problems: (page) => openLinked(page, DIAGRAM_WITH_FINDINGS),
        status: (page) => webApp(page).showInvalidFileStatus('diagram'),
        // A fresh visit: the page without a diagram in its link.
        async emptyState(page) {
          await page.goto('/');
          await webApp(page).waitUntilReady();
        },
        toast: (page, fixture) => webApp(page).toast(fixture),
      },
      // The text Export as .__EXT__ and Share would carry.
      documentState: (page) => page.evaluate(() => window.app!.canvas.modeler.exportText()),
      labelEditor: nodeLabelEditor(),
      shortcutsDialog: diagramShortcutsDialog('webapp'),
      drop: {
        // A .__EXT__ file has no MIME type the browser knows; a picture is refused while dragged.
        accepted: { name: 'diagram.__EXT__', type: '', text: diagramNotation.exampleText },
        rejected: { name: 'picture.png', type: 'image/png', text: 'x' },
      },
    },
    test,
    {
      onSkip(caseName, skips) {
        throw new Error(`shell conformance "${caseName}" skipped: ${describeSkips(skips)}`);
      },
    },
  );
});
