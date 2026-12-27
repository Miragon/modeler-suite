import { readFileSync } from "node:fs";
import { test, type Page } from "@playwright/test";
import { parseWebListing } from "@miragon/modeler-shell/core";
import { registerShellConformance, type ShellSkip } from "@miragon/modeler-shell/testing";
import { serializeDocumentText, parseDocumentText } from "@miragon/context-maps-schema-model";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";
import { mapLink, waitForApp } from "./support/app.js";
import { contextNameEditor } from "./support/label-editor.js";
import { MAP_WITH_FINDINGS } from "./support/maps.js";
import { contextMapShortcutsDialog } from "./support/shortcuts-dialog.js";

/** The bundled example, as a host reads it from the notation. */
const sampleReading = parseDocumentText(contextMapsNotation.exampleText);
if (!sampleReading.ok) throw new Error(sampleReading.error);
const SAMPLE_DOCUMENT = sampleReading.document;

/** The listing the web app's Vite config writes into the head, for the discoverability case. */
const listing = parseWebListing(
  JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).modelerSuite
    .listing,
);

/**
 * The shell's conformance kit against the real web app (the web host of guide §5.2): geometry at
 * three sizes with the primary action, the legal line, the legend and the raised zoom row, the
 * legend's start state on a phone and above it, ARIA and keyboard models, keyboard creation from
 * the palette, a context's name editor that the shell's zoom, fit and refit leave open and
 * uncommitted, the light-only mode under any system setting, the start screen, toasts, the
 * problems list with rows that select their relationship, the drop zone and a clean teardown. The
 * web app has no inspector and no invalid-file state (it edits no text, and a file it cannot read
 * leaves the map as it was), so the harness declares both absent; any skip fails the suite. Every
 * case but `emptyFile` opens the example; `documents` adds the empty map after "New diagram" on
 * the start screen, on which `emptyFile` checks 100 % and the empty-file hint in the middle, gone
 * with the first context, and `appearance` runs as well.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

/** Pages that start every visit without the browser's copy of a map or a legend state. */
const freshPages = new WeakSet<Page>();

/** The web host's empty document: the start screen of a fresh visit, then its "New diagram". */
async function openNewDiagram(page: Page): Promise<void> {
  await page.goto("about:blank");
  await page.goto("/");
  await waitForApp(page);
  await page.getByRole("button", { name: "New diagram" }).click();
  await page.locator('[data-chrome="empty-state"]').waitFor({ state: "hidden" });
}

test.describe("web app: shell conformance", () => {
  test.describe.configure({ timeout: 90_000 });

  registerShellConformance<Page>(
    {
      host: "web",
      listing,
      themes: contextMapsNotation.themes,
      // A first visit to the example, with the system's appearance the kit emulated.
      async open(page, { size, document: documentKey }) {
        if (!freshPages.has(page)) {
          freshPages.add(page);
          await page.addInitScript(() => {
            try {
              localStorage.clear();
            } catch {
              // A blocked storage holds no map either.
            }
          });
        }
        await page.setViewportSize(size);
        if (documentKey === "empty") {
          await openNewDiagram(page);
          return;
        }
        // Going to the open page's link again changes at most its fragment, which keeps the page
        // and with it the legend's start state of the last size.
        await page.goto("about:blank");
        await page.goto(mapLink(SAMPLE_DOCUMENT));
        await waitForApp(page);
      },
      documents: ["empty"],
      async destroy(page) {
        await page.evaluate(() => window.__contextMapsApp?.destroy());
      },
      absent: ["inspector", "invalid"],
      show: {
        async legend(page) {
          await page.evaluate(() => window.__contextMapsApp?.shell.legend?.setOpen(true));
        },
        // A link to a map with findings of the semantic rules: the pill and its list, each row on
        // the relationship it concerns.
        async problems(page) {
          await page.goto(mapLink(MAP_WITH_FINDINGS));
          await waitForApp(page);
        },
        async status(page) {
          await page.evaluate(() => {
            const shell = window.__contextMapsApp!.shell;
            shell.setStatus({
              severity: "danger",
              text: shell.messages.invalidFile("context map"),
            });
          });
        },
        // A fresh visit: the page without a map in its link or in the browser's copy.
        async emptyState(page) {
          await page.goto("/");
          await waitForApp(page);
        },
        async toast(page, { status, text, actionLabel }) {
          await page.evaluate(
            ({ status, text, actionLabel }) => {
              window.__contextMapsApp?.shell.toast({
                status,
                text,
                ...(actionLabel ? { action: { label: actionLabel, onSelect() {} } } : {}),
              });
            },
            { status, text, actionLabel },
          );
        },
      },
      // A commit shows in the map the app saves to the browser and writes into the link.
      documentState: (page) => page.evaluate(() => window.__cmModeler.exportText()),
      labelEditor: contextNameEditor(),
      drop: {
        accepted: {
          name: "conference.cm.json",
          type: "application/json",
          text: serializeDocumentText(SAMPLE_DOCUMENT),
        },
        rejected: { name: "map.png", type: "image/png", text: "x" },
      },
      // The groups of the web app's Help entry, with its File keys (apps/webapp/src/main.ts).
      shortcutsDialog: contextMapShortcutsDialog("webapp", { fileKeys: true }),
    },
    test,
    {
      onSkip(caseName, skips) {
        throw new Error(`shell conformance "${caseName}" skipped: ${describeSkips(skips)}`);
      },
    },
  );
});
