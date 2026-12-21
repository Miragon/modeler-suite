// Geist and Geist Mono (Miragon's typefaces, SIL OFL), self-hosted: no font CDN (offline, GDPR).
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
// The renderer's stylesheet brings the vendored tokens, diagram-js.css and the canvas mapping; the
// chrome's stylesheet, with its dialog, comes last.
import "@miragon/event-storming-renderer/assets/event-storming.css";
import "@miragon/modeler-shell/shell.css";
import {
  boardMenu,
  boardShortcuts,
  type BoardLevels,
  type EventStormingAggregates,
  type TypeCaptions,
} from "@miragon/event-storming-renderer";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";
import { openShellDialog } from "@miragon/modeler-shell";
import { startWebModeler, type WebModelerApp } from "@miragon/modeler-shell/web";
import { BoardCanvas, PICTURE_BACKGROUND } from "./board-canvas.js";
import { OpenError } from "./open-error.js";
import { TYPE_CAPTIONS_PREFERENCE } from "./preferences.js";

const REPOSITORY_URL = "https://github.com/Miragon/modeler-suite/tree/main/modelers/event-storming";

/** The board's own entries of the web app's menu. */
class WebBoardMenu {
  readonly #app: WebModelerApp<BoardCanvas>;

  constructor(app: WebModelerApp<BoardCanvas>) {
    this.#app = app;
  }

  /** The board's own entries: the level, the type captions, "Aggregates…", its exports, the keys. */
  entries() {
    const app = this.#app;
    const modeler = app.canvas.diagram;
    const aggregates = modeler.get<EventStormingAggregates>("eventStormingAggregates");
    return boardMenu({
      levels: modeler.get<BoardLevels>("eventStormingModeling"),
      typeCaptions: modeler.get<TypeCaptions>("eventStormingViewOptions"),
      onTypeCaptionsToggled: (visible) => TYPE_CAPTIONS_PREFERENCE.write(visible),
      aggregates: {
        hasAggregates: () => aggregates.hasAggregates(),
        showAggregates: () => {
          aggregates.showDialog({ container: app.shell.root, openDialog: openShellDialog });
        },
      },
      exports: {
        png: { onSelect: () => void app.exportPicture("png") },
        svg: { onSelect: () => void app.exportPicture("svg") },
        transparentPng: { onSelect: () => void app.exportPicture("png-transparent") },
        json: {
          // The board's own order, not serializeBoard's canonical one: the importer stacks stickies
          // in array order, so a sorted export would reopen with overlapping stickies swapped.
          onSelect: () =>
            app.exportText({
              suffix: ".json",
              mimeType: "application/json",
              text: () => JSON.stringify(modeler.exportMap(), null, 2),
            }),
        },
        storm: { onSelect: () => app.exportText(), shortcut: app.saveShortcut },
      },
      showKeyboardShortcuts: () =>
        app.shell.showShortcutsDialog(boardShortcuts(app.shell, { fileKeys: true })),
    });
  }
}

const root = document.getElementById("app");
if (!root) throw new Error("index.html has no #app root.");

const app = await startWebModeler(root, {
  notation: eventStormingNotation,
  canvas: (chrome) => {
    const canvas = new BoardCanvas(chrome);
    // A view preference of this browser: applied before the first import, never part of the link.
    if (TYPE_CAPTIONS_PREFERENCE.read() === false) {
      canvas.diagram.get<TypeCaptions>("eventStormingViewOptions").setTypeCaptionsVisible(false);
    }
    return canvas;
  },
  startScreen: __START_SCREEN__,
  documentNoun: "board",
  newTitle: "New board",
  placeholderTitles: ["Untitled board"],
  fileTypes: [".storm", ".json", ".txt", "application/json", "text/plain"],
  fileBase: "event-storming-board",
  pictureBackground: PICTURE_BACKGROUND,
  legal: { links: [{ label: "GitHub", href: REPOSITORY_URL }] },
  menu: (app) => new WebBoardMenu(app).entries(),
  texts: { openFailed: (fileName, error) => new OpenError(fileName, error).text() },
  // Guide §8 (design system 1.23.0): an empty diagram after the start screen shows the empty-file
  // hint, without "Insert example": the File group's "Show example" opens the example.
  chrome: { emptyHint: {} },
});

/** For the console and the e2e suite: the board's modeler, and the app once it started. */
Object.assign(globalThis, { __eventStormingViewer: app.canvas.diagram, __eventStormingApp: app });
