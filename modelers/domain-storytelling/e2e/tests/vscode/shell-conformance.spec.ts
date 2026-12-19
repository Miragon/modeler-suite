import { test, type Page } from "@playwright/test";
import {
  VsCodeWebviewPage,
  registerShellConformance,
  type ShellSkip,
} from "@miragon/modeler-shell/testing";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { diagramLabelEditor } from "../support/label-editor.js";
import { diagramShortcutsDialog } from "../support/shortcuts-dialog.js";
import { shippedWebview } from "./support/webview.js";

/**
 * The shell's conformance kit against the real VS Code webview (main.ts inside the VS Code stub):
 * geometry at three sizes, ARIA and keyboard models, chrome keys and select all that never reach
 * VS Code while undo and redo do, keyboard creation from egon-core's palette, a label being typed
 * across the shell's zoom, fit and refit, the read-only lock of an invalid file, the Problems view's
 * count, the appearance VS Code requests (a light-only story stays light, high contrast passes),
 * the shipped bundle under the webview's CSP and a clean teardown. Any skip fails the suite.
 * `documents` adds the story "New Empty Domain Story" writes and a file of zero bytes: each opens at
 * 100 % with the empty-file hint, which the first actor takes away (the `emptyFile` case), and the
 * appearance case runs on them too.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

/** What a half-typed edit in the text editor beside the story leaves in the document. */
const INVALID_DOCUMENT = '{\n  "domainStory": {\n    "businessObjects": [\n      { "id": "shape_';

/** The edits the webview has sent the extension host: each one would land in the document. */
const editsSent = async (page: Page): Promise<number> =>
  (await new VsCodeWebviewPage(page).posted()).filter((message) => message.type === "edit").length;

test.describe("VS Code webview: shell conformance", () => {
  test.describe.configure({ timeout: 60_000 });

  registerShellConformance<Page>(
    {
      host: "ide",
      themes: domainStorytellingNotation.themes,
      csp: { open: (page, context) => shippedWebview.open(page, context) },
      open: (page, context) => new VsCodeWebviewPage(page).openFor(context),
      documents: ["empty", "blank"],
      destroy: (page) => new VsCodeWebviewPage(page).destroy(),
      absent: [
        // Domain Storytelling's pictographic notation explains itself in the palette's tooltips;
        // egon-core draws no key of its symbols.
        "legend",
        // egon-core edits every property on the canvas (labels, activity numbers in place); it has
        // no side panel.
        "inspector",
        // VS Code owns the file commands, and no story setting is edited from the menu: it holds
        // only the PNG and SVG exports and the shortcuts dialog.
        "canvasMenuAction",
      ],
      // A commit shows as an edit message to the extension host, which writes the document.
      documentState: async (page) => `${await editsSent(page)} edits`,
      labelEditor: diagramLabelEditor(),
      show: {
        // The way the extension host reports diagnostics: a `problems` message.
        problems: (page) => new VsCodeWebviewPage(page).showProblems(2, 1),
        status: (page) => new VsCodeWebviewPage(page).showInvalidFileStatus("domain story"),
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
