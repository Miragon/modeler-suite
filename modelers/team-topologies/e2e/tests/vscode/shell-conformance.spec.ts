import { test, type Page } from "@playwright/test";
import { registerShellConformance, type ShellSkip } from "@miragon/modeler-shell/testing";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";
import { teamLabelEditor } from "../support/labelEditor.js";
import { diagramShortcutsDialog } from "../support/shortcuts-dialog.js";
import { shippedWebview, webview } from "./support/webview.js";

/**
 * The modeler shell's conformance kit against the real VS Code webview (main.ts inside the VS
 * Code stub): geometry at three sizes, the legend closed on a first visit at every size, ARIA and
 * keyboard models, chrome keys and select all that never reach VS Code, keyboard creation from the
 * palette, a label editor that the shell's zoom, fit and refit leave open, the read-only lock of an
 * invalid file, the appearance VS Code requests (a light-only diagram stays light, high contrast
 * passes) and a clean teardown. Team Topologies has every island of the IDE column (legend and
 * inspector included). Absent is only a File or Model action without a dialog: the IDE host has no
 * File group, and the webview's Model group holds only the shell's Legend checkbox. Any other skip
 * fails the suite.
 * `documents` adds the diagram "New Empty Diagram" writes and a file of zero bytes: each opens at
 * 100 % with the empty-file hint, which the first team takes away (the `emptyFile` case), and the
 * appearance case runs on them too.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

async function sentEdits(page: Page): Promise<number> {
  return (await webview(page).posted()).filter((message) => message.type === "edit").length;
}

test.describe("VS Code webview: shell conformance", () => {
  test.describe.configure({ timeout: 90_000 });

  registerShellConformance<Page>(
    {
      host: "ide",
      themes: teamTopologiesNotation.themes,
      csp: { open: (page, context) => shippedWebview.open(page, context) },
      open: (page, context) => webview(page).openFor(context),
      documents: ["empty", "blank"],
      destroy: (page) => webview(page).destroy(),
      absent: ["canvasMenuAction"],
      show: {
        async legend(page) {
          await page.evaluate(() => window.shell?.legend?.setOpen(true));
        },
        problems: (page) => webview(page).showProblems(2, 1),
        status: (page) => webview(page).showInvalidFileStatus("Team Topologies diagram"),
        // The inspector opens with a selection, the way a click on an element opens it.
        async inspector(page) {
          await page.evaluate(() => {
            const diagram = window.modeler!.diagram;
            const team = diagram
              .get<{ get(id: string): unknown }>("elementRegistry")
              .get("team_checkout");
            diagram.get<{ select(element: unknown): void }>("selection").select(team);
          });
          await page.waitForFunction(
            () =>
              document.querySelector<HTMLElement>('[data-chrome="inspector"]')?.hidden === false,
          );
        },
        // The invalid-file state the way the extension host causes it: an update the document
        // parser rejects (the text editor holds a half-typed value).
        async invalid(page) {
          const text = await page.evaluate(() =>
            window.modeler!.exportText().replace('"type": "platform",', '"type": "plat'),
          );
          await webview(page).postFromHost({ type: "update", text });
        },
      },
      documentState: async (page) => String(await sentEdits(page)),
      labelEditor: teamLabelEditor(),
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
