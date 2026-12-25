import { readFileSync } from "node:fs";
import { test, type Page } from "@playwright/test";
import { parseWebListing } from "@miragon/modeler-shell/core";
import { registerShellConformance, type ShellSkip } from "@miragon/modeler-shell/testing";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { diagramLabelEditor } from "./support/label-editor.js";
import { diagramShortcutsDialog } from "./support/shortcuts-dialog.js";
import { exportText, linkTo, webApp } from "./support/webapp.js";

const EXAMPLE_DOCUMENT = domainStorytellingNotation.exampleText;

/**
 * The listing the web app's Vite config writes into the head (its JSON-LD names the GPL), for the
 * discoverability case.
 */
const listing = parseWebListing(
  JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).modelerSuite
    .listing,
);

/**
 * The shell's conformance kit against the real web app (the web host of guide §5.2): geometry at
 * three sizes with the primary action, the legal line and the raised zoom row, ARIA and keyboard
 * models, keyboard creation from egon-core's palette, a label being typed across the shell's zoom,
 * fit and refit, the focus after a File action, the light-only mode under any system setting, the
 * start screen, toasts, the drop zone and a clean teardown. Any skip fails the suite.
 * `documents` adds the empty story after "New diagram" on the start screen: at 100 % with the
 * empty-file hint in the middle, gone with the first actor (the `emptyFile` case), and the
 * appearance case runs on it too.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

/** Pages that start every visit without the autosaved story of an earlier one. */
const freshPages = new WeakSet<Page>();

/** The web host's empty document: the start screen of a fresh visit, then its "New diagram". */
async function openNewStory(page: Page): Promise<void> {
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
      themes: domainStorytellingNotation.themes,
      // The kit emulates the system's colour scheme and contrast before every open.
      async open(page, { size, document: documentKey }) {
        if (!freshPages.has(page)) {
          freshPages.add(page);
          await webApp(page).forgetStoredPreferences();
        }
        await page.setViewportSize(size);
        if (documentKey === "empty") {
          await openNewStory(page);
          return;
        }
        // A link changes only the fragment: a fresh document mounts the shell again.
        await page.goto("about:blank");
        await page.goto(await linkTo(EXAMPLE_DOCUMENT));
        await webApp(page).waitUntilReady();
      },
      documents: ["empty"],
      destroy: (page) => webApp(page).destroy(),
      absent: [
        // Domain Storytelling's pictographic notation explains itself in the palette's tooltips;
        // egon-core draws no key of its symbols.
        "legend",
        // egon-core edits every property on the canvas (labels, activity numbers in place); it has
        // no side panel.
        "inspector",
        // A file that is no domain story is refused before the import (documentProblems) and
        // leaves the canvas as it was, with a toast: the web app never shows an invalid file.
        "invalid",
        // A story that passes that check imports without a warning, so there is no problems list.
        "problems",
      ],
      show: {
        status: (page) => webApp(page).showInvalidFileStatus("domain story"),
        // A fresh visit: the page without a story in its link or in the storage.
        async emptyState(page) {
          await page.goto("/");
          await webApp(page).waitUntilReady();
        },
        toast: (page, fixture) => webApp(page).toast(fixture),
      },
      // A commit shows in what the app autosaves: the EGN text of the canvas.
      documentState: exportText,
      labelEditor: diagramLabelEditor(),
      drop: {
        // An .egn file carries no MIME type, so only its name decides at the drop.
        accepted: { name: "buying-a-cinema-ticket.egn", type: "", text: EXAMPLE_DOCUMENT },
        // A picture is refused already while it is dragged and, dropped all the same, opens nothing.
        rejected: { name: "story.png", type: "image/png", text: "x" },
      },
      // The groups of the web app's Help entry, with its File keys (apps/webapp/src/main.ts).
      shortcutsDialog: diagramShortcutsDialog("webapp", { fileKeys: true }),
    },
    test,
    {
      onSkip(caseName, skips) {
        throw new Error(`shell conformance "${caseName}" skipped: ${describeSkips(skips)}`);
      },
    },
  );
});
