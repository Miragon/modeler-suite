import { test, type Page } from "@playwright/test";
import { OrcaPage, registerShellConformance, type ShellSkip } from "@miragon/modeler-shell/testing";
import { domainEventLabelEditor } from "../support/shell-kit.js";
import { boardShortcutsDialog } from "../support/shortcuts-dialog.js";
import { shippedOrcaEditor } from "./support/orca.js";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";

const EVENT_STORMING_THEMES = eventStormingNotation.themes;

/**
 * The shell's conformance kit against the Orca editor (apps/orca/src/main.ts inside the Orca
 * stub), the same cases as the VS Code webview's on the `ide` host. Orca has no diagnostics for a
 * custom editor, so the problems pill is absent next to the legend, the inspector and a canvas
 * action in the menu; the `csp` case runs the built plugin under Orca's frame policy.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

test.describe("Orca editor: shell conformance", () => {
  test.describe.configure({ timeout: 60_000 });

  registerShellConformance<Page>(
    {
      host: "ide",
      ideHost: "orca",
      themes: EVENT_STORMING_THEMES,
      csp: { open: (page, context) => shippedOrcaEditor.open(page, context) },
      open: (page, context) => new OrcaPage(page).openFor(context),
      documents: ["empty", "blank"],
      destroy: (page) => new OrcaPage(page).destroy(),
      absent: ["problems", "legend", "inspector", "canvasMenuAction"],
      documentState: async (page) => String((await new OrcaPage(page).tab()).edits),
      labelEditor: domainEventLabelEditor(),
      show: {
        status: (page) => new OrcaPage(page).showInvalidFileStatus("Event Storming board"),
        // The DSL reads every text, so the hook makes the import of an outside write fail.
        invalid: (page) => new OrcaPage(page).failNextImport("title Broken\n"),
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
