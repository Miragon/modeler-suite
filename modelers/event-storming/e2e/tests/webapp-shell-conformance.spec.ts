import { readFileSync } from "node:fs";
import { test, type Page } from "@playwright/test";
import { parseWebListing } from "@miragon/modeler-shell/core";
import { registerShellConformance, type ShellSkip } from "@miragon/modeler-shell/testing";
import { DeflateLinkCodec } from "@miragon/modeler-shell/web";
import { domainEventLabelEditor } from "./support/shell-kit.js";
import { boardShortcutsDialog } from "./support/shortcuts-dialog.js";
import { exportDSL, webApp } from "./support/viewer.js";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";

/** The web app's share link: the board compressed in the address's hash. */
const shareLink = new DeflateLinkCodec();

const EXAMPLE_BOARD = eventStormingNotation.exampleText;
const EVENT_STORMING_THEMES = eventStormingNotation.themes;

/** The listing the web app's Vite config writes into the head, for the discoverability case. */
const listing = parseWebListing(
  JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).modelerSuite
    .listing,
);

/**
 * The shell's conformance kit against the real web app (the web host of guide §5.2): geometry at
 * three sizes with the primary action, the legal line and the raised zoom row, ARIA and keyboard
 * models, keyboard creation from the palette, a label editor the chrome's zoom, fit and refit keep
 * open, the focus after a File action, the light-only mode under any system setting, the start
 * screen, toasts, the problems list, the drop zone and a clean teardown. The web app has neither a
 * legend nor an inspector, no invalid-file state (an import that fails leaves the board as it was)
 * and no problem that points at an element, so the harness declares them absent; any skip fails
 * the suite.
 * `documents` adds the empty board after "New diagram" on the start screen: at 100 % with the
 * empty-file hint in the middle, gone with the first sticky (the `emptyFile` case), and the
 * appearance case runs on it too.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

/** The example with two lines the parser cannot take: two text rows in the problems list. */
const BOARD_WITH_FINDINGS = `${EXAMPLE_BOARD}\nevent Broken [abc, 20]\nOrder Placed -> Nowhere\n`;

/** Pages that start every visit without a stored preference (type captions, appearance). */
const freshPages = new WeakSet<Page>();

/** The web host's empty document: the start screen of a fresh visit, then its "New diagram". */
async function openNewDiagram(page: Page): Promise<void> {
  await page.goto("about:blank");
  await page.goto("/");
  await webApp(page).waitUntilReady();
  await webApp(page).startNewDiagram();
}

test.describe("web app: shell conformance", () => {
  test.describe.configure({ timeout: 60_000 });

  registerShellConformance<Page>(
    {
      host: "web",
      listing,
      themes: EVENT_STORMING_THEMES,
      // The kit emulates the system's colour scheme and contrast before every open.
      async open(page, { size, document: documentKey }) {
        if (!freshPages.has(page)) {
          freshPages.add(page);
          await webApp(page).forgetStoredPreferences();
        }
        await page.setViewportSize(size);
        if (documentKey === "empty") {
          await openNewDiagram(page);
          return;
        }
        await page.goto(`/${await shareLink.hashOf(EXAMPLE_BOARD)}`);
        await webApp(page).waitUntilReady();
      },
      documents: ["empty"],
      destroy: (page) => webApp(page).destroy(),
      // The web app's problems come from the parser and name lines, never elements (a JSON board
      // with a dangling pin is refused before the import), so no row of its list selects.
      absent: ["legend", "inspector", "invalid", "problemSelection"],
      show: {
        // A link to a board with findings, loaded fresh: the import the user started reports them
        // to the pill and its list, as the app's real path does.
        async problems(page) {
          await page.goto(`/?problems${await shareLink.hashOf(BOARD_WITH_FINDINGS)}`);
          await webApp(page).waitUntilReady();
        },
        status: (page) => webApp(page).showInvalidFileStatus("Event Storming board"),
        // A fresh visit: the page without a board in its link.
        async emptyState(page) {
          await page.goto("/");
          await webApp(page).waitUntilReady();
        },
        toast: (page, fixture) => webApp(page).toast(fixture),
      },
      // A sticky's label editor over the chrome's zoom, fit and refit (contract L5): the board
      // text is what Export as .storm and Share would carry.
      documentState: exportDSL,
      labelEditor: domainEventLabelEditor(),
      drop: {
        // A .storm file has no MIME type the browser knows; a picture is refused already while
        // it is dragged and, dropped all the same, opens nothing.
        accepted: { name: "board.storm", type: "", text: EXAMPLE_BOARD },
        rejected: { name: "map.png", type: "image/png", text: "x" },
      },
      // The groups of the web app's Help entry, with its File keys (apps/webapp/src/main.ts).
      shortcutsDialog: boardShortcutsDialog("webapp", { fileKeys: true }),
    },
    test,
    {
      onSkip(caseName, skips) {
        throw new Error(`shell conformance "${caseName}" skipped: ${describeSkips(skips)}`);
      },
    },
  );
});
