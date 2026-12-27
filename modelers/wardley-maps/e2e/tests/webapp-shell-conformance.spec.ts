import { readFileSync } from "node:fs";
import { test, type Page } from "@playwright/test";
import { parseWebListing } from "@miragon/modeler-shell/core";
import { registerShellConformance, type ShellSkip } from "@miragon/modeler-shell/testing";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";
import { DeflateLinkCodec } from "@miragon/modeler-shell/web";
import { kettleLabelEditor } from "./support/label-editor.js";
import { mapShortcutsDialog } from "./support/shortcuts-dialog.js";
import { exportDSL, webApp } from "./support/viewer.js";

/** The web app's share link: the map compressed in the address's hash. */
const shareLink = new DeflateLinkCodec();

/** The listing the web app's Vite config writes into the head, for the discoverability case. */
const listing = parseWebListing(
  JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).modelerSuite
    .listing,
);

/**
 * The shell's conformance kit against the real web app (the web host of guide §5.2): geometry at
 * three sizes with the primary action, the legal line and the raised zoom row, ARIA and keyboard
 * models, keyboard creation from the palette, a label editor that the chrome's zoom, fit and refit
 * leave open, the light-only mode under any system setting, the start screen, toasts, the problems
 * list, the drop zone and a clean teardown. The web app has neither a legend nor an inspector, and
 * no invalid-file state (the DSL reads every text, and a file that is no map leaves the map as it
 * was), so the harness declares them absent; any skip fails the suite.
 * `documents` adds the empty map after "New diagram" on the start screen: fitted to its plot with
 * the empty-file hint in the middle, gone with the first component (the `emptyFile` case), and the
 * appearance case runs on it too.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

/** The example with two lines the parser cannot take: two text rows in the problems list. */
const MAP_WITH_FINDINGS = `${wardleyNotation.exampleText}compnent Typo [0.2, 0.2]\nCup -> Nowhere\n`;

/** The web host's empty document: the start screen of a fresh visit, then its "New diagram". */
async function openNewDiagram(page: Page): Promise<void> {
  await page.goto("about:blank");
  await page.goto("/");
  await webApp(page).waitUntilReady();
  await webApp(page).startNewDiagram();
}

test.describe("web app: shell conformance", () => {
  test.describe.configure({ timeout: 90_000 });

  registerShellConformance<Page>(
    {
      host: "web",
      listing,
      themes: wardleyNotation.themes,
      // The kit emulates the system's colour scheme and contrast before every open.
      async open(page, { size, document: documentKey }) {
        await page.setViewportSize(size);
        if (documentKey === "empty") {
          await openNewDiagram(page);
          return;
        }
        await page.goto(`/${await shareLink.hashOf(wardleyNotation.exampleText)}`);
        await webApp(page).waitUntilReady();
      },
      documents: ["empty"],
      destroy: (page) => webApp(page).destroy(),
      // The import findings name lines, never elements a row could select.
      absent: ["legend", "inspector", "invalid", "problemSelection"],
      show: {
        // A link to a map with findings, loaded fresh: the import the user started reports them
        // to the pill and its list, as the app's real path does.
        async problems(page) {
          await page.goto(`/?problems${await shareLink.hashOf(MAP_WITH_FINDINGS)}`);
          await webApp(page).waitUntilReady();
        },
        status: (page) => webApp(page).showInvalidFileStatus("Wardley map"),
        // A fresh visit: the page without a map in its link.
        async emptyState(page) {
          await page.goto("/");
          await webApp(page).waitUntilReady();
        },
        toast: (page, fixture) => webApp(page).toast(fixture),
      },
      drop: {
        // A .wmap file has no MIME type the browser knows; a picture is refused already while it
        // is dragged and, dropped all the same, opens nothing.
        accepted: { name: "tea-shop.wmap", type: "", text: wardleyNotation.exampleText },
        rejected: { name: "map.png", type: "image/png", text: "x" },
      },
      // Every edit goes into the map the link and the download carry.
      documentState: exportDSL,
      labelEditor: kettleLabelEditor(),
      // The groups of the web app's Help entry: its File keys and "?" (apps/webapp/src/main.ts).
      shortcutsDialog: mapShortcutsDialog("webapp", { fileKeys: true, shortcutsKey: "?" }),
    },
    test,
    {
      onSkip(caseName, skips) {
        throw new Error(`shell conformance "${caseName}" skipped: ${describeSkips(skips)}`);
      },
    },
  );
});
