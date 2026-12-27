import { test, type Page } from "@playwright/test";
import { OrcaPage, registerShellConformance, type ShellSkip } from "@miragon/modeler-shell/testing";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";
import { diagramLabelEditor } from "../support/label-editor.js";
import { diagramShortcutsDialog } from "../support/shortcuts-dialog.js";
import { shippedOrcaEditor } from "./support/orca.js";

/**
 * The shell's conformance kit against the Orca editor (apps/orca/src/main.ts inside the Orca
 * stub), the cases of the VS Code webview's on the `ide` host. Orca has no diagnostics for a custom
 * editor, so the problems pill is absent next to the legend, the inspector and a canvas action in
 * the menu; the `csp` case runs the built plugin under Orca's frame policy.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

/** What a half-typed edit in the text editor beside the diagram leaves in the document. */
const INVALID_DOCUMENT = '{\n  "connections": [\n    {\n      "connectionType": "seq';

test.describe("Orca editor: shell conformance", () => {
  test.describe.configure({ timeout: 60_000 });

  registerShellConformance<Page>(
    {
      host: "ide",
      ideHost: "orca",
      themes: valueChainNotation.themes,
      csp: { open: (page, context) => shippedOrcaEditor.open(page, context) },
      open: (page, context) => new OrcaPage(page).openFor(context),
      documents: ["empty", "blank"],
      destroy: (page) => new OrcaPage(page).destroy(),
      absent: ["problems", "legend", "inspector", "canvasMenuAction"],
      documentState: async (page) => `${(await new OrcaPage(page).tab()).edits} edits`,
      labelEditor: diagramLabelEditor(),
      show: {
        status: (page) => new OrcaPage(page).showInvalidFileStatus("value chain diagram"),
        // The invalid-file state the way Orca causes it: an outside write that does not parse.
        invalid: (page) => new OrcaPage(page).replace(INVALID_DOCUMENT),
      },
      shortcutsDialog: diagramShortcutsDialog("webview"),
    },
    test,
    {
      onSkip(caseName, skips) {
        throw new Error(`shell conformance "${caseName}" skipped: ${describeSkips(skips)}`);
      },
    },
  );
});
