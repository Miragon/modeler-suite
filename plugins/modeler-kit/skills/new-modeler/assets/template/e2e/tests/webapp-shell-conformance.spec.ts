import { readFileSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import { parseWebListing } from '@miragon/modeler-shell/core';
import { registerShellConformance, type ShellSkip } from '@miragon/modeler-shell/testing';
import { THEMES } from '@miragon/__NOTATION__-renderer/themes';
import { EXAMPLE } from '../../apps/webapp/src/example.js';
import { linkHash } from '../../apps/webapp/src/link.js';
import { labelEditorHooks } from './support/label-editor.js';
import { shortcutsDialogHooks } from './support/shortcuts-dialog.js';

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

/** The app started and shows a diagram (a hash-only navigation keeps the page and replaces it). */
const showsDiagram = (page: Page) =>
  page.waitForFunction(
    () =>
      window.app?.ready === true &&
      !window.app.shell.isEmptyStateShown() &&
      document.querySelector('.djs-shape') !== null,
  );

/** The web host's empty document: the start screen of a fresh visit, then its "New diagram". */
async function openNewDiagram(page: Page): Promise<void> {
  await page.goto('about:blank');
  await page.goto('/');
  await page.waitForFunction(() => window.app?.shell.isEmptyStateShown() === true);
  await page.getByRole('button', { name: 'New diagram' }).click();
  await page.locator('[data-chrome="empty-state"]').waitFor({ state: 'hidden' });
}

test.describe('web app: shell conformance', () => {
  test.describe.configure({ timeout: 60_000 });

  registerShellConformance<Page>(
    {
      host: 'web',
      listing,
      themes: THEMES,
      async open(page, { size, document: documentKey }) {
        await page.setViewportSize(size);
        if (documentKey === 'empty') {
          await openNewDiagram(page);
          return;
        }
        await page.goto(`/${linkHash(EXAMPLE)}`);
        await showsDiagram(page);
      },
      documents: ['empty'],
      async destroy(page) {
        await page.evaluate(() => window.app?.destroy());
      },
      // No legend, no inspector; a failed import leaves the diagram as it was (no invalid-file
      // state); the parser's problems name lines, not elements (no row selects one).
      absent: ['legend', 'inspector', 'invalid', 'problemSelection'],
      show: {
        async problems(page) {
          await page.goto(
            `/?problems${linkHash(`${EXAMPLE}node broken [1, 2]\nnot a statement\n`)}`,
          );
          await showsDiagram(page);
        },
        async status(page) {
          await page.evaluate(() => {
            const shell = window.app!.shell;
            shell.setStatus({ severity: 'danger', text: shell.messages.invalidFile('diagram') });
          });
        },
        async emptyState(page) {
          await page.goto('/');
          await page.waitForFunction(() => window.app?.shell.isEmptyStateShown() === true);
        },
        async toast(page, { status, text, actionLabel }) {
          await page.evaluate(
            ({ status, text, actionLabel }) => {
              window.app!.shell.toast({
                status,
                text,
                ...(actionLabel ? { action: { label: actionLabel, onSelect() {} } } : {}),
              });
            },
            { status, text, actionLabel },
          );
        },
      },
      documentState: (page) => page.evaluate(() => window.app!.modeler.exportText()),
      labelEditor: labelEditorHooks(),
      shortcutsDialog: shortcutsDialogHooks('webapp'),
      drop: {
        // A .__EXT__ file has no MIME type the browser knows; a picture is refused while dragged.
        accepted: { name: 'diagram.__EXT__', type: '', text: EXAMPLE },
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
