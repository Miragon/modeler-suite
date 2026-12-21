import { test, type Page } from "@playwright/test";
import {
  VsCodeWebviewPage,
  registerShellConformance,
  type ShellSkip,
} from "@miragon/modeler-shell/testing";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";
import { diagramLabelEditor } from "../support/label-editor.js";
import { diagramShortcutsDialog } from "../support/shortcuts-dialog.js";
import { shippedWebview } from "./support/webview.js";

/**
 * The shell's conformance kit against the real VS Code webview (main.ts inside the VS Code stub):
 * geometry at three sizes, ARIA and keyboard models, chrome keys and select all that never reach
 * VS Code while undo and redo do, keyboard creation from the palette, a label being typed across
 * the shell's zoom, fit and refit, the read-only lock of an invalid file, the appearance VS Code
 * requests (a light-only diagram stays light, high contrast passes) and a clean teardown. Value
 * chains have neither a legend nor an inspector, so the harness declares them absent and the kit
 * asserts they never show. The menu has no File or Model action either (`canvasMenuAction`): VS Code
 * owns the file commands, and no document setting is edited from the menu. Any other skip fails.
 * `documents` adds the diagram "New Empty Value Chain Diagram" writes and a file of zero bytes:
 * each opens at 100 % with the empty-file hint, which the first step takes away (the `emptyFile`
 * case), and the appearance case runs on them too.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

/** What a half-typed edit in the text editor beside the diagram leaves in the document. */
const INVALID_DOCUMENT = '{\n  "connections": [\n    {\n      "connectionType": "seq';

/** The edits the webview has sent the extension host: each one would land in the document. */
const editsSent = async (page: Page): Promise<number> =>
  (await new VsCodeWebviewPage(page).posted()).filter((message) => message.type === "edit").length;

test.describe("VS Code webview: shell conformance", () => {
  test.describe.configure({ timeout: 60_000 });

  registerShellConformance<Page>(
    {
      host: "ide",
      themes: valueChainNotation.themes,
      csp: { open: (page, context) => shippedWebview.open(page, context) },
      open: (page, context) => new VsCodeWebviewPage(page).openFor(context),
      documents: ["empty", "blank"],
      destroy: (page) => new VsCodeWebviewPage(page).destroy(),
      absent: ["legend", "inspector", "canvasMenuAction"],
      // A commit shows as an edit message to the extension host, which writes the document.
      documentState: async (page) => `${await editsSent(page)} edits`,
      labelEditor: diagramLabelEditor(),
      show: {
        // The way the extension host reports diagnostics: a `problems` message.
        problems: (page) => new VsCodeWebviewPage(page).showProblems(2, 1),
        status: (page) => new VsCodeWebviewPage(page).showInvalidFileStatus("value chain diagram"),
        // The invalid-file state the way the extension host causes it: an update that does not parse.
        invalid: (page) =>
          new VsCodeWebviewPage(page).postFromHost({ type: "update", text: INVALID_DOCUMENT }),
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
