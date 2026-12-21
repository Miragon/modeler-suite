import { readFileSync } from "node:fs";
import { test, type Page } from "@playwright/test";
import { parseWebListing } from "@miragon/modeler-shell/core";
import { registerShellConformance, type ShellSkip } from "@miragon/modeler-shell/testing";
import { stickyLabelEditor } from "./support/label-editor.js";
import { openNotesPanel } from "./support/notes-panel.js";
import { canvasShortcutsDialog } from "./support/shortcuts-dialog.js";
import { exportText, linkTo, webApp as app } from "./support/webapp.js";
import { businessModelCanvasNotation } from "@miragon/business-model-canvas-dsl/notation";

const EXAMPLE_DOCUMENT = businessModelCanvasNotation.exampleText;

/** The listing the web app's Vite config writes into the head, for the discoverability case. */
const listing = parseWebListing(
  JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).modelerSuite
    .listing,
);

/**
 * The shell's conformance kit against the real web app (the web host of guide §5.2): geometry at
 * three sizes with the primary action, the legal line and the raised zoom row, ARIA and keyboard
 * models, keyboard creation from the palette, a label being typed across the shell's zoom, fit and
 * refit, the focus after a File action, the light-only mode under any system setting, the start
 * screen, toasts, the drop zone, the legend, the notes panel in the inspector and a clean teardown.
 * The web app has no invalid-file state (a file that is no canvas is refused before the import and
 * leaves the canvas as it was) and no problems list, so the harness declares them absent; any skip
 * fails the suite. `documents` adds the empty canvas after "New diagram" on the start screen,
 * without an empty-file hint, since every empty block explains itself; the appearance case runs on
 * it too.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

/** Pages that start every visit without the autosaved diagram of an earlier one. */
const freshPages = new WeakSet<Page>();

/** The web host's empty document: the start screen of a fresh visit, then its "New diagram". */
async function openNewDiagram(page: Page): Promise<void> {
  await page.goto("about:blank");
  await page.goto("/");
  await app(page).waitUntilReady();
  await app(page).startNewDiagram();
}

test.describe("web app: shell conformance", () => {
  test.describe.configure({ timeout: 60_000 });

  registerShellConformance<Page>(
    {
      host: "web",
      listing,
      themes: businessModelCanvasNotation.themes,
      // The kit emulates the system's colour scheme and contrast before every open.
      async open(page, { size, document: documentKey }) {
        if (!freshPages.has(page)) {
          freshPages.add(page);
          await app(page).forgetStoredPreferences();
        }
        await page.setViewportSize(size);
        if (documentKey === "empty") {
          await openNewDiagram(page);
          return;
        }
        // A link changes only the fragment: a fresh document mounts the shell again.
        await page.goto("about:blank");
        await page.goto(await linkTo(EXAMPLE_DOCUMENT));
        await app(page).waitUntilReady();
      },
      documents: ["empty"],
      // A sticky flows into its block, so Enter puts the first one into its slot, not the middle.
      firstElement: "slot",
      // Every empty block explains itself, so the canvas has no empty-file hint.
      emptyHint: "none",
      destroy: (page) => app(page).destroy(),
      absent: ["invalid", "problems"],
      show: {
        inspector: openNotesPanel,
        async legend(page) {
          await page.evaluate(() => window.__businessModelCanvasApp?.shell.legend?.setOpen(true));
        },
        status: (page) => app(page).showInvalidFileStatus("business model canvas"),
        // A fresh visit: the page without a diagram in its link or in the storage.
        async emptyState(page) {
          await page.goto("/");
          await app(page).waitUntilReady();
        },
        toast: (page, fixture) => app(page).toast(fixture),
      },
      // A commit shows in what the app autosaves: the canonical text of the canvas.
      documentState: exportText,
      labelEditor: stickyLabelEditor(),
      drop: {
        accepted: {
          name: "miragon.bmc",
          type: "text/plain",
          text: EXAMPLE_DOCUMENT,
        },
        // A picture is refused already while it is dragged and, dropped all the same, opens nothing.
        rejected: { name: "map.png", type: "image/png", text: "x" },
      },
      // The groups of the web app's Help entry, with its File keys (apps/webapp/src/main.ts).
      shortcutsDialog: canvasShortcutsDialog("webapp"),
    },
    test,
    {
      onSkip(caseName, skips) {
        throw new Error(`shell conformance "${caseName}" skipped: ${describeSkips(skips)}`);
      },
    },
  );
});
