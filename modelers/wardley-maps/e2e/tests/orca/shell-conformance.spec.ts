import { test, type Page } from "@playwright/test";
import { registerShellConformance, type ShellSkip } from "@miragon/modeler-shell/testing";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";
import { kettleLabelEditor } from "../support/label-editor.js";
import { mapShortcutsDialog } from "../support/shortcuts-dialog.js";
import { orcaEditor, shippedOrcaEditor } from "./support/orca.js";

/**
 * The shell's conformance kit against the Orca editor (apps/orca/src/main.ts inside the Orca
 * stub), the cases of the VS Code webview's on the `ide` host. Orca has no diagnostics for a custom
 * editor, so the problems pill is absent next to the legend, the inspector and a canvas action in
 * the menu; the `csp` case runs the built plugin under Orca's frame policy.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

test.describe("Orca editor: shell conformance", () => {
  test.describe.configure({ timeout: 90_000 });

  registerShellConformance<Page>(
    {
      host: "ide",
      ideHost: "orca",
      themes: wardleyNotation.themes,
      csp: { open: (page, context) => shippedOrcaEditor.open(page, context) },
      open: (page, context) => orcaEditor(page).openFor(context),
      documents: ["empty", "blank"],
      destroy: (page) => orcaEditor(page).destroy(),
      absent: ["problems", "legend", "inspector", "canvasMenuAction"],
      show: {
        status: (page) => orcaEditor(page).showInvalidFileStatus("Wardley map"),
        // OWM reads every text, so the hook makes the import of an outside write fail.
        invalid: (page) => orcaEditor(page).failNextImport("title Broken\n"),
      },
      documentState: async (page) => String((await orcaEditor(page).tab()).edits),
      labelEditor: kettleLabelEditor(),
      shortcutsDialog: mapShortcutsDialog("webview"),
    },
    test,
    {
      onSkip(caseName, skips) {
        throw new Error(`shell conformance "${caseName}" skipped: ${describeSkips(skips)}`);
      },
    },
  );
});
