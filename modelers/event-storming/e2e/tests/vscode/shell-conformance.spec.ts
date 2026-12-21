import { test, type Page } from "@playwright/test";
import {
  VsCodeWebviewPage,
  registerShellConformance,
  type ShellSkip,
} from "@miragon/modeler-shell/testing";
import { domainEventLabelEditor } from "../support/shell-kit.js";
import { boardShortcutsDialog } from "../support/shortcuts-dialog.js";
import { shippedWebview } from "./support/webview.js";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";

const EVENT_STORMING_THEMES = eventStormingNotation.themes;

/**
 * The shell's conformance kit against the real VS Code webview (main.ts inside the VS Code stub):
 * geometry at three sizes, ARIA and keyboard models, chrome keys and select all that never reach
 * VS Code, keyboard creation from the palette, a label editor the shell's zoom, fit and refit keep
 * open, the read-only lock of an invalid file, the appearance VS Code requests (a light-only board
 * stays light, high contrast passes) and a clean teardown. Event Storming has neither a legend nor
 * an inspector, and the webview's menu has no action that hands the focus to the canvas, so the
 * harness declares them absent and the kit asserts they never show; any skip fails the suite.
 * `documents` adds the board "New Empty Board" writes and a file of zero bytes: each opens at
 * 100 % with the empty-file hint, which the first sticky takes away (the `emptyFile` case), and
 * the appearance case runs on them too.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

/** The edits the webview has sent the extension host: each one would land in the document. */
const editsSent = async (page: Page): Promise<number> =>
  (await new VsCodeWebviewPage(page).posted()).filter((message) => message.type === "edit").length;

test.describe("VS Code webview: shell conformance", () => {
  test.describe.configure({ timeout: 60_000 });

  registerShellConformance<Page>(
    {
      host: "ide",
      themes: EVENT_STORMING_THEMES,
      csp: { open: (page, context) => shippedWebview.open(page, context) },
      open: (page, context) => new VsCodeWebviewPage(page).openFor(context),
      documents: ["empty", "blank"],
      destroy: (page) => new VsCodeWebviewPage(page).destroy(),
      // The webview's Model group holds only toggles and dialog entries (the Level radios, the
      // Type captions checkbox and "Aggregates…", whose dialog gives the focus back to the menu
      // trigger, guide §5.4); File actions are VS Code's own (guide §13.5), so no menu action
      // hands the focus to the canvas.
      absent: ["legend", "inspector", "canvasMenuAction"],
      // A sticky's label editor over the shell's zoom, fit and refit (contract L5): an edit the
      // webview posts is what VS Code would write into the document.
      documentState: async (page) => String(await editsSent(page)),
      labelEditor: domainEventLabelEditor(),
      show: {
        problems: (page) => new VsCodeWebviewPage(page).showProblems(2, 1),
        status: (page) => new VsCodeWebviewPage(page).showInvalidFileStatus("Event Storming board"),
        // The invalid-file state the way the extension host causes it: an update the modeler
        // cannot import. The DSL reads every text today, so the hook makes that one import fail.
        invalid: (page) => new VsCodeWebviewPage(page).failNextImport("title Broken\n"),
      },
      shortcutsDialog: boardShortcutsDialog("webview"),
    },
    test,
    {
      onSkip(caseName, skips) {
        throw new Error(`shell conformance "${caseName}" skipped: ${describeSkips(skips)}`);
      },
    },
  );
});
