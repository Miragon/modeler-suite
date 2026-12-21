import { test, type Page } from '@playwright/test';
import {
  VsCodeWebviewPage,
  registerShellConformance,
  type ShellSkip,
} from '@miragon/modeler-shell/testing';
import { diagramNotation } from '@miragon/__NOTATION__-dsl/notation';
import { nodeLabelEditor } from '../support/label-editor.js';
import { diagramShortcutsDialog } from '../support/shortcuts-dialog.js';
import { shippedWebview } from './support/webview.js';

/**
 * The shell's conformance kit against the real VS Code webview inside the shell's VS Code stub
 * (the `ide` host): geometry, ARIA and keys that never reach VS Code, keyboard creation, the label
 * editor across the shell's zoom, fit and refit, the read-only lock of an invalid file, the
 * appearance VS Code requests (a light-only modeler stays light, high contrast passes), reduced
 * motion, forced colours, the canvas's overlay layers, the shell's shortcuts dialog with the
 * renderer's groups and a clean teardown. `documents` adds the file the "New Empty Diagram"
 * command writes and a file of zero bytes: each opens at 100 % with the empty-file hint, which the
 * first element takes away (the `emptyFile` case), and the appearance case runs on them too. `csp`
 * opens the production bundle under the webview's CSP. Any skip fails.
 */
const describeSkips = (skips: readonly ShellSkip[]) =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join('; ');

/** A document the canvas cannot show: two nodes with one id. */
const INVALID_DIAGRAM = 'node a "Twice" [0, 0]\nnode a "Twice" [200, 0]\n';

test.describe('VS Code webview: shell conformance', () => {
  test.describe.configure({ timeout: 60_000 });

  registerShellConformance<Page>(
    {
      host: 'ide',
      themes: diagramNotation.themes,
      csp: { open: (page, context) => shippedWebview.open(page, context) },
      open: (page, context) => new VsCodeWebviewPage(page).openFor(context),
      documents: ['empty', 'blank'],
      destroy: (page) => new VsCodeWebviewPage(page).destroy(),
      // No legend, no inspector; VS Code has no File group and the menu no Model group, so no
      // entry acts on the canvas (a Model action without a dialog would: then drop it from here).
      absent: ['legend', 'inspector', 'canvasMenuAction'],
      documentState: (page) => page.evaluate(() => window.modeler!.exportText()),
      labelEditor: nodeLabelEditor(),
      shortcutsDialog: diagramShortcutsDialog('webview'),
      show: {
        problems: (page) => new VsCodeWebviewPage(page).showProblems(2, 1),
        status: (page) => new VsCodeWebviewPage(page).showInvalidFileStatus('diagram'),
        // The way the extension host makes the file invalid: an update the canvas cannot show.
        invalid: (page) =>
          new VsCodeWebviewPage(page).postFromHost({ type: 'update', text: INVALID_DIAGRAM }),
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
