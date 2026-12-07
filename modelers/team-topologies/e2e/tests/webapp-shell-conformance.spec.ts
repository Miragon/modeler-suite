import { readFileSync } from "node:fs";
import { test, type Page } from "@playwright/test";
import { parseWebListing } from "@miragon/modeler-shell/core";
import { registerShellConformance, type ShellSkip } from "@miragon/modeler-shell/testing";
import { TEAM_TOPOLOGIES_THEMES } from "../../packages/renderer/src/theme/themes.js";
import { SAMPLE_TEXT, diagramLink, documentWithWarnings, sampleDocument } from "./support/app.js";
import { typeIntoLabelEditor } from "./support/labelEditor.js";
import { waitForApp } from "./support/modeler.js";
import { diagramShortcutsDialog } from "./support/shortcuts-dialog.js";

/** The listing the web app's Vite config writes into the head, for the discoverability case. */
const listing = parseWebListing(
  JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).modelerSuite
    .listing,
);

/**
 * The shell's conformance kit against the real web app (the web host of guide §5.2): geometry at
 * three sizes with the primary action, the legal line, the legend, the inspector and the raised
 * zoom row, the legend closed on a first visit at every size, ARIA and keyboard models, the focus
 * after a click on a File action, keyboard creation from the palette, a label editor that the
 * shell's zoom, fit and refit leave open, the light-only mode under any system setting, the start
 * screen, toasts, the problems list with rows that select their annotation, the drop zone and a
 * clean teardown. The web app has no invalid-file state (it edits no text, and a file it cannot
 * read leaves the diagram as it was), so the harness declares only that absent; any skip fails the
 * suite.
 * `documents` adds the empty diagram after "New diagram" on the start screen: at 100 % with the
 * empty-file hint in the middle, gone with the first team (the `emptyFile` case), and the
 * appearance case runs on it too.
 */
const describeSkips = (skips: readonly ShellSkip[]): string =>
  skips.map((skip) => `${skip.hook}: ${skip.reason}`).join("; ");

/** Pages that start every visit without the browser's copy of a diagram or a legend state. */
const freshPages = new WeakSet<Page>();

/** The document as the web app would save it. */
function currentDocument(page: Page): Promise<string> {
  return page.evaluate(() =>
    JSON.stringify(
      (
        window as unknown as { __ttModeler: { exportDocument(): unknown } }
      ).__ttModeler.exportDocument(),
    ),
  );
}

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
      themes: TEAM_TOPOLOGIES_THEMES,
      // The kit emulates the system's colour scheme and contrast before every open.
      async open(page, { size, document: documentKey }) {
        if (!freshPages.has(page)) {
          freshPages.add(page);
          await page.addInitScript(() => {
            try {
              localStorage.clear();
            } catch {
              // A blocked storage holds no diagram either.
            }
          });
        }
        await page.setViewportSize(size);
        if (documentKey === "empty") {
          await openNewDiagram(page);
          return;
        }
        // A new document, as on a first visit: from the app, a link that changes only the fragment
        // keeps the page, and the shell reads the legend's start state once per mount.
        await page.goto("about:blank");
        await page.goto(diagramLink(sampleDocument()));
        await waitForApp(page);
      },
      documents: ["empty"],
      async destroy(page) {
        await page.evaluate(() => window.__ttApp?.destroy());
      },
      absent: ["invalid"],
      show: {
        async legend(page) {
          await page.evaluate(() => window.__ttApp?.shell.legend?.setOpen(true));
        },
        // A link to a diagram with annotations whose element is gone: the import the visitor
        // started reports them to the pill and its list, each row on its annotation.
        async problems(page) {
          await page.goto(diagramLink(documentWithWarnings()));
          await waitForApp(page);
        },
        async status(page) {
          await page.evaluate(() => {
            const shell = window.__ttApp!.shell;
            shell.setStatus({
              severity: "danger",
              text: shell.messages.invalidFile("Team Topologies diagram"),
            });
          });
        },
        // The inspector opens with a selection, the way a click on an element opens it.
        async inspector(page) {
          await page.evaluate(() => {
            const modeler = (
              window as unknown as {
                __ttModeler: { get<T>(name: string): T };
              }
            ).__ttModeler;
            const team = modeler
              .get<{ get(id: string): unknown }>("elementRegistry")
              .get("team_checkout");
            modeler.get<{ select(element: unknown): void }>("selection").select(team);
          });
          await page.waitForFunction(
            () =>
              document.querySelector<HTMLElement>('[data-chrome="inspector"]')?.hidden === false,
          );
        },
        // A fresh visit: the page without a diagram in its link or in the browser's copy.
        async emptyState(page) {
          await page.goto("/");
          await waitForApp(page);
        },
        async toast(page, { status, text, actionLabel }) {
          await page.evaluate(
            ({ status, text, actionLabel }) => {
              window.__ttApp?.shell.toast({
                status,
                text,
                ...(actionLabel ? { action: { label: actionLabel, onSelect() {} } } : {}),
              });
            },
            { status, text, actionLabel },
          );
        },
      },
      documentState: currentDocument,
      labelEditor: { open: typeIntoLabelEditor },
      drop: {
        // A .tt file has no MIME type the browser knows; a picture is refused already while it is
        // dragged and, dropped all the same, opens nothing.
        accepted: { name: "online-shop.tt", type: "", text: SAMPLE_TEXT },
        rejected: { name: "map.png", type: "image/png", text: "x" },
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
