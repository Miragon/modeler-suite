// Geist and Geist Mono, bundled: no font CDN (offline use, GDPR).
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
// The renderer's stylesheet (the vendored tokens, diagram-js.css, the canvas mapping), then the
// chrome's. Imported by name: the production build drops the renderer entry's own CSS import, since
// the package declares only its CSS files as side effects.
import "@miragon/c4-renderer/assets/c4.css";
import "@miragon/modeler-shell/shell.css";
import { COLORS, SHORTCUTS_KEY, c4Menu } from "@miragon/c4-renderer";
import { c4Notation } from "@miragon/c4-dsl/notation";
import {
  startWebModeler,
  type TextExport,
  type WebModelerApp,
  type WebModelerOptions,
} from "@miragon/modeler-shell/web";
import { C4WebCanvas, UnreadableFileError } from "./c4-canvas.js";
import { OPENABLE_FILE_TYPES, STRUCTURIZR_EXTENSION } from "./files.js";
import { WorkspaceProblems } from "./problems.js";
import { BrowserWorkspaceStore, LegendStorage } from "./storage.js";

const REPOSITORY_URL = "https://github.com/Miragon/modeler-suite/tree/main/modelers/c4";

/**
 * The least time between two writes of the address bar. WebKit refuses the 101st history write
 * within 10 seconds, and a held arrow key moves the selection about 30 times a second.
 */
const LINK_WRITE_INTERVAL_MS = 250;

/** The C4 Modeler's web app: its options, and the canvas they made. */
class C4WebApp {
  #canvas: C4WebCanvas | undefined;
  readonly #legendStorage = new LegendStorage();

  static #reasonOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  /** The whole workspace under the name Structurizr's own tools open, byte for byte. */
  static #structurizrExport(app: WebModelerApp<C4WebCanvas>): TextExport {
    return {
      suffix: STRUCTURIZR_EXTENSION,
      mimeType: "text/plain;charset=utf-8",
      text: () => app.canvas.exportText(),
    };
  }

  static #c4AppMenu(app: WebModelerApp<C4WebCanvas>) {
    return c4Menu({
      modeler: app.canvas.modeler,
      exports: {
        png: { onSelect: () => void app.exportPicture("png") },
        svg: { onSelect: () => void app.exportPicture("svg") },
        text: { onSelect: () => app.exportText(), shortcut: app.saveShortcut },
        structurizr: { onSelect: () => app.exportText(C4WebApp.#structurizrExport(app)) },
      },
      showKeyboardShortcuts: () => app.canvas.showShortcuts(),
      shortcutsKey: SHORTCUTS_KEY,
    });
  }

  /** The C4 Modeler's web app; the problems are the workspace's as it is now, after every change. */
  options(): WebModelerOptions<C4WebCanvas> {
    const legendStorage = this.#legendStorage;
    return {
      notation: { ...c4Notation, findings: (text) => this.#canvas?.findingsOf(text) ?? [] },
      canvas: (chrome) => (this.#canvas = new C4WebCanvas(chrome)),
      startScreen: { ...__START_SCREEN__, komet: "/miragon-komet-blau.svg" },
      documentNoun: "diagram",
      // A new workspace has no name, so the tab names the app.
      newTitle: "",
      fileTypes: OPENABLE_FILE_TYPES,
      fileBase: "workspace",
      pictureBackground: COLORS.paper,
      legal: { links: [{ label: "GitHub", href: REPOSITORY_URL }] },
      menu: C4WebApp.#c4AppMenu,
      link: {
        leastIntervalMs: LINK_WRITE_INTERVAL_MS,
        shareWithQuery: true,
        // A damaged link stays in the address bar, to copy or report, until a document opens.
        keepsBrokenLink: true,
      },
      store: new BrowserWorkspaceStore(),
      problems: "live",
      texts: {
        brokenLink:
          "Couldn't read the workspace in this link. Check that you copied the whole link.",
        linkNotOpened: (error) =>
          `Couldn't open the workspace in this link. ${C4WebApp.#reasonOf(error)}`,
        openFailed: (fileName, error) =>
          error instanceof UnreadableFileError
            ? `Couldn't read “${fileName}”. Check that it's a text file.`
            : `Couldn't open “${fileName}”. ${C4WebApp.#reasonOf(error)}`,
        importedWithProblems: (count, pillLabel, severities) =>
          WorkspaceProblems.openedWithProblemsText(
            severities ?? { errors: 0, warnings: count },
            pillLabel,
          ),
        storedUnreadable:
          "Couldn't restore the workspace of your last visit. Start a new diagram or open a file.",
      },
      chrome: {
        messages: { canvas: "C4 diagram" },
        // The renderer draws the rows into the live body after the start (connectLegend).
        legend: {
          render: () => undefined,
          open: legendStorage.readOpen(),
          onToggle: (open) => legendStorage.writeOpen(open),
        },
        inspector: { label: "Properties" },
        // Guide §8 (design system 1.23.0): an empty diagram after the start screen shows the
        // empty-file hint, without "Insert example": the File group's "Show example" opens it.
        emptyHint: {},
      },
    };
  }
}

const root = document.getElementById("app");
if (!root) throw new Error("index.html has no #app root.");

const app = await startWebModeler(root, new C4WebApp().options());
app.canvas.connectApp(app);

/** For the e2e suite and the console: the app's parts and its teardown. */
Object.assign(globalThis, {
  app: {
    ready: true,
    shell: app.shell,
    modeler: app.canvas.modeler,
    connection: app.connection,
    destroy: () => app.destroy(),
  },
});
