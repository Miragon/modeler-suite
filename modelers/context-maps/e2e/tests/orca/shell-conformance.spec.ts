import { test, type Page } from "@playwright/test";
import { OrcaPage, registerShellConformance, type ShellSkip } from "@miragon/modeler-shell/testing";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";
import { contextNameEditor } from "../support/label-editor.js";
import { contextMapShortcutsDialog } from "../support/shortcuts-dialog.js";
import { INVALID_MAP } from "../vscode/support/webview.js";
import { orcaTab, shippedOrcaEditor } from "./support/orca.js";

/**
 * The shell's conformance kit against the Orca editor (apps/orca/src/main.ts inside the Orca
 * stub), the cases of the VS Code webview's on the `ide` host, the legend included. Orca has no
 * diagnostics for a custom editor, so the problems pill is absent; the `csp` case runs the built
 * plugin under Orca's frame policy.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

test.describe("Orca editor: shell conformance", () => {
  test.describe.configure({ timeout: 90_000 });

  registerShellConformance<Page>(
    {
      host: "ide",
      ideHost: "orca",
      themes: contextMapsNotation.themes,
      csp: { open: (page, context) => shippedOrcaEditor.open(page, context) },
      // Orca has no high-contrast theme: the editor follows the system's prefers-contrast.
      open: (page, context) => new OrcaPage(page).openFor(context),
      documents: ["empty", "blank"],
      async destroy(page) {
        await page.evaluate(() => {
          window.connection?.destroy();
          window.modeler?.destroy();
          window.shell?.destroy();
        });
      },
      absent: ["problems", "inspector", "canvasMenuAction"],
      show: {
        async legend(page) {
          await page.evaluate(() => window.shell?.legend?.setOpen(true));
        },
        async status(page) {
          await page.evaluate(() => {
            const shell = window.shell!;
            shell.setStatus({
              severity: "danger",
              text: shell.messages.invalidFile("context map"),
            });
          });
        },
        async invalid(page) {
          await page.evaluate((text) => window.__modelerShellOrcaStub!.replace(text), INVALID_MAP);
        },
      },
      documentState: async (page) => String((await orcaTab(page)).edits),
      labelEditor: contextNameEditor(),
      shortcutsDialog: contextMapShortcutsDialog("webview"),
    },
    test,
    {
      onSkip(caseName, skips) {
        throw new Error(`shell conformance "${caseName}" skipped: ${describeSkips(skips)}`);
      },
    },
  );
});
