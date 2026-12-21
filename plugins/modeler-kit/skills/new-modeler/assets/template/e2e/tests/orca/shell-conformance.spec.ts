import { test, type Page } from '@playwright/test';
import { OrcaPage, registerShellConformance, type ShellSkip } from '@miragon/modeler-shell/testing';
import { diagramNotation } from '@miragon/__NOTATION__-dsl/notation';
import { nodeLabelEditor } from '../support/label-editor.js';
import { diagramShortcutsDialog } from '../support/shortcuts-dialog.js';
import { shippedOrcaEditor } from './support/orca.js';

/**
 * The shell's conformance kit against the Orca editor (apps/orca/src/main.ts inside the shell's
 * Orca stub), the cases of the VS Code webview's on the `ide` host. Orca has no diagnostics for a
 * custom editor, so the problems pill is absent. The `csp` case runs the built plugin under Orca's
 * frame policy. Any skip fails.
 */
const describeSkips = (skips: readonly ShellSkip[]) =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join('; ');

/** A document the canvas cannot show: two nodes with one id. */
const INVALID_DIAGRAM = 'node a "Twice" [0, 0]\nnode a "Twice" [200, 0]\n';

test.describe('Orca editor: shell conformance', () => {
  test.describe.configure({ timeout: 60_000 });

  registerShellConformance<Page>(
    {
      host: 'ide',
      ideHost: 'orca',
      themes: diagramNotation.themes,
      csp: { open: (page, context) => shippedOrcaEditor.open(page, context) },
      open: (page, context) => new OrcaPage(page).openFor(context),
      documents: ['empty', 'blank'],
      destroy: (page) => new OrcaPage(page).destroy(),
      absent: ['legend', 'inspector', 'problems', 'canvasMenuAction'],
      documentState: async (page) => `${(await new OrcaPage(page).tab()).edits} edits`,
      labelEditor: nodeLabelEditor(),
      shortcutsDialog: diagramShortcutsDialog('webview'),
      show: {
        status: (page) => new OrcaPage(page).showInvalidFileStatus('diagram'),
        // The way Orca makes the file invalid: an outside change the canvas cannot show.
        invalid: (page) => new OrcaPage(page).replace(INVALID_DIAGRAM),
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
