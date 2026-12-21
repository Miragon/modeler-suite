import { test, type Page } from "@playwright/test";
import { registerShellConformance, type ShellSkip } from "@miragon/modeler-shell/testing";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";
import { teamLabelEditor } from "../support/labelEditor.js";
import { diagramShortcutsDialog } from "../support/shortcuts-dialog.js";
import { shippedOrcaEditor, orcaEditor } from "./support/orca.js";

/**
 * The shell's conformance kit against the Orca editor (apps/orca/src/main.ts inside the Orca
 * stub), the cases of the VS Code webview's on the `ide` host, legend and inspector included.
 * Orca has no diagnostics for a custom editor, so the problems pill is absent; the `csp` case runs
 * the built plugin under Orca's frame policy.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

test.describe("Orca editor: shell conformance", () => {
  test.describe.configure({ timeout: 90_000 });

  registerShellConformance<Page>(
    {
      host: "ide",
      ideHost: "orca",
      themes: teamTopologiesNotation.themes,
      csp: { open: (page, context) => shippedOrcaEditor.open(page, context) },
      // Orca has no high-contrast theme: the editor follows the system's prefers-contrast.
      open: (page, context) => orcaEditor(page).openFor(context),
      documents: ["empty", "blank"],
      destroy: (page) => orcaEditor(page).destroy(),
      absent: ["problems", "canvasMenuAction"],
      show: {
        async legend(page) {
          await page.evaluate(() => window.shell?.legend?.setOpen(true));
        },
        status: (page) => orcaEditor(page).showInvalidFileStatus("Team Topologies diagram"),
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
        async invalid(page) {
          const text = await page.evaluate(() =>
            window.modeler!.exportText().replace('"type": "platform",', '"type": "plat'),
          );
          await orcaEditor(page).replace(text);
        },
      },
      documentState: async (page) => String((await orcaEditor(page).tab()).edits),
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
