import { test, type Page } from "@playwright/test";
import { OrcaPage, registerShellConformance, type ShellSkip } from "@miragon/modeler-shell/testing";
import { stickyLabelEditor } from "../support/label-editor.js";
import { openNotesPanel } from "../support/notes-panel.js";
import { canvasShortcutsDialog } from "../support/shortcuts-dialog.js";
import { shippedOrcaEditor } from "./support/orca.js";
import { businessModelCanvasNotation } from "@miragon/business-model-canvas-dsl/notation";

/**
 * The shell's conformance kit against the Orca editor (apps/orca/src/main.ts inside the Orca
 * stub), the cases of the VS Code webview's on the `ide` host. Orca has no diagnostics for a custom
 * editor, so the problems pill is absent, and so is a canvas action in the menu; the notes panel
 * opens in the inspector. The `csp` case runs the built plugin under Orca's frame policy.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

/** What a half-typed edit in the text editor beside the canvas can leave: an id taken twice. */
const INVALID_DOCUMENT = JSON.stringify({
  channels: {
    items: [
      { id: "shop", text: "Shop" },
      { id: "shop", text: "Fair" },
    ],
  },
});

test.describe("Orca editor: shell conformance", () => {
  test.describe.configure({ timeout: 60_000 });

  registerShellConformance<Page>(
    {
      host: "ide",
      ideHost: "orca",
      themes: businessModelCanvasNotation.themes,
      csp: { open: (page, context) => shippedOrcaEditor.open(page, context) },
      // Orca has no high-contrast theme: the editor follows the system's prefers-contrast.
      open: (page, context) => new OrcaPage(page).openFor(context),
      documents: ["empty", "blank"],
      // A sticky flows into its block, so Enter puts the first one into its slot, not the middle.
      firstElement: "slot",
      // Every empty block explains itself, so the canvas has no empty-file hint.
      emptyHint: "none",
      destroy: (page) => new OrcaPage(page).destroy(),
      absent: ["problems", "canvasMenuAction"],
      documentState: async (page) => `${(await new OrcaPage(page).tab()).edits} edits`,
      labelEditor: stickyLabelEditor(),
      show: {
        inspector: openNotesPanel,
        async legend(page) {
          await page.evaluate(() => window.shell?.legend?.setOpen(true));
        },
        status: (page) => new OrcaPage(page).showInvalidFileStatus("business model canvas"),
        invalid: (page) => new OrcaPage(page).replace(INVALID_DOCUMENT),
      },
      shortcutsDialog: canvasShortcutsDialog("ide"),
    },
    test,
    {
      onSkip(caseName, skips) {
        throw new Error(`shell conformance "${caseName}" skipped: ${describeSkips(skips)}`);
      },
    },
  );
});
