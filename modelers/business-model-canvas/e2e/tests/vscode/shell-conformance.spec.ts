import { test, type Page } from "@playwright/test";
import {
  VsCodeWebviewPage,
  registerShellConformance,
  type ShellSkip,
} from "@miragon/modeler-shell/testing";
import { stickyLabelEditor } from "../support/label-editor.js";
import { openNotesPanel } from "../support/notes-panel.js";
import { canvasShortcutsDialog } from "../support/shortcuts-dialog.js";
import { countOf, shippedWebview } from "./support/webview.js";
import { businessModelCanvasNotation } from "@miragon/business-model-canvas-dsl/notation";

/**
 * The shell's conformance kit against the real VS Code webview (main.ts inside the VS Code stub):
 * geometry at three sizes, ARIA and keyboard models, chrome keys and select all that never reach
 * VS Code while undo and redo do, keyboard creation from the palette, a label being typed across
 * the shell's zoom, fit and refit, the read-only lock of an invalid file, the appearance VS Code
 * requests (a light-only canvas stays light, high contrast passes) and a clean teardown. The canvas
 * has a legend (the folded corner of a sticky with notes) and the notes panel in the inspector. The
 * menu has no canvas action (`canvasMenuAction`): VS Code owns the file commands, and the Model
 * group holds the title dialog and the notes checkbox. Any other skip fails. `documents` adds the
 * canvas "New Empty Business Model Canvas" writes and a file of zero bytes, both without an
 * empty-file hint, since every empty block explains itself; the appearance case runs on them too.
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

test.describe("VS Code webview: shell conformance", () => {
  test.describe.configure({ timeout: 60_000 });

  registerShellConformance<Page>(
    {
      host: "ide",
      themes: businessModelCanvasNotation.themes,
      csp: { open: (page, context) => shippedWebview.open(page, context) },
      open: (page, context) => new VsCodeWebviewPage(page).openFor(context),
      documents: ["empty", "blank"],
      // A sticky flows into its block, so Enter puts the first one into its slot, not the middle.
      firstElement: "slot",
      // Every empty block explains itself, so the canvas has no empty-file hint.
      emptyHint: "none",
      destroy: (page) => new VsCodeWebviewPage(page).destroy(),
      absent: ["canvasMenuAction"],
      // A commit shows as an edit message to the extension host, which writes the document.
      documentState: async (page) =>
        `${countOf(await new VsCodeWebviewPage(page).posted(), "edit")} edits`,
      labelEditor: stickyLabelEditor(),
      show: {
        inspector: openNotesPanel,
        async legend(page) {
          await page.evaluate(() => window.shell?.legend?.setOpen(true));
        },
        // The way the extension host reports diagnostics: a `problems` message.
        problems: (page) => new VsCodeWebviewPage(page).showProblems(2, 1),
        status: (page) =>
          new VsCodeWebviewPage(page).showInvalidFileStatus("business model canvas"),
        // The invalid-file state the way the extension host causes it: an update that does not parse.
        invalid: (page) =>
          new VsCodeWebviewPage(page).postFromHost({ type: "update", text: INVALID_DOCUMENT }),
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
