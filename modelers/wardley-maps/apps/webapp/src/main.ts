// Geist and Geist Mono (Miragon's typefaces, SIL OFL), self-hosted: no font CDN (offline, GDPR).
// Notes and axis captions are italic; the shortcut chips and the map text are Geist Mono.
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist/wght-italic.css";
import "@fontsource-variable/geist-mono/wght.css";
// The renderer's stylesheet brings the vendored tokens, diagram-js.css, the canvas mapping and the
// map's dialogs and popovers; then the web app's text dialogs; the chrome's stylesheet comes last.
import "@miragon/wardley-renderer/assets/wardley.css";
import "./style.css";
import "@miragon/modeler-shell/shell.css";
import {
  EXPLORE_CHANGED,
  createAxisLabelsPopover,
  createMapSizePopover,
  createTitleDialog,
  mapMenu,
  mapShortcuts,
  type LabelDeduplicatedEvent,
  type MapMenu,
  type WardleyExplore,
} from "@miragon/wardley-renderer";
import { DEFAULT_MAP_TITLE, serializeMap } from "@miragon/wardley-schema-model";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";
import { commandKeyLabel, defaultMessages, detectPlatform } from "@miragon/modeler-shell";
import { startWebModeler, type TextExport, type WebModelerApp } from "@miragon/modeler-shell/web";
import { MapCanvas, PICTURE_BACKGROUND } from "./map-canvas.js";
import { MapFileReader } from "./io.js";
import { PLACEHOLDER_TITLES } from "./map-file.js";
import { MapInput, SHORTCUTS_KEY } from "./map-input.js";
import { MapLinkCodec } from "./share-link.js";
import { START_SCREEN } from "./start-screen.js";
import { TextDialogFactory } from "./text-dialog.js";

const REPOSITORY_URL = "https://github.com/Miragon/modeler-suite/tree/main/modelers/wardley-maps";
/** Extensions for the file picker and the drop; the MIME types decide during a drag (guide §9). */
const MAP_FILE_TYPES = [".wmap", ".owm", ".json", "application/json", "text/plain"];
const BROKEN_LINK_TEXT =
  "This map link is incomplete or damaged. Ask the sender to share it again or to send the .wmap file.";

/** The web app's map menu and the exports and shortcuts it offers. */
class WebMenu {
  readonly #app: WebModelerApp<MapCanvas>;

  constructor(app: WebModelerApp<MapCanvas>) {
    this.#app = app;
  }

  /** The map in either text format, as the Export menu and the text dialogs save it. */
  static mapTextExport(mode: "dsl" | "json", text: () => string): TextExport {
    return mode === "dsl"
      ? { suffix: ".wmap", mimeType: "text/plain;charset=utf-8", text }
      : { suffix: ".json", mimeType: "application/json", text };
  }

  /** The map's menu groups, the same as in VS Code, plus the web app's title and text views. */
  menu(): MapMenu {
    const app = this.#app;
    const { modeler } = app.canvas;
    const explore = modeler.get<WardleyExplore>("wardleyExplore");
    const jsonExport = WebMenu.mapTextExport("json", () => serializeMap(modeler.exportMap()));
    const map = mapMenu({
      explore,
      mapTitle: () => dialogs.title.open(),
      mapSize: () => dialogs.mapSize.open(),
      axisLabels: () => dialogs.axisLabels.open(),
      exports: {
        png: { onSelect: () => void app.exportPicture("png") },
        svg: { onSelect: () => void app.exportPicture("svg") },
        transparentPng: { onSelect: () => void app.exportPicture("png-transparent") },
        json: { onSelect: () => app.exportText(jsonExport) },
        wmap: { onSelect: () => app.exportText(), shortcut: app.saveShortcut },
      },
      showKeyboardShortcuts: () => this.showShortcuts(),
      shortcutsKey: SHORTCUTS_KEY,
    });
    return {
      ...map,
      model: [
        ...map.model,
        {
          kind: "dialog",
          id: "edit-dsl",
          label: "Edit as OWM-DSL…",
          disabled: () => explore.isActive(),
          onSelect: () => dialogs.text.open("dsl", app.canvas.exportText()),
        },
        {
          kind: "dialog",
          id: "view-json",
          label: "View as JSON…",
          // Reading the map changes nothing, so it stays usable on a read-only canvas.
          keepEnabledWhenReadOnly: true,
          onSelect: () => dialogs.text.open("json", jsonExport.text()),
        },
      ],
    };
  }

  showShortcuts(): void {
    this.#app.shell.showShortcutsDialog(
      mapShortcuts(this.#app.shell, { fileKeys: true, shortcutsKey: SHORTCUTS_KEY }),
    );
  }
}

const platform = detectPlatform(navigator);
const copyKeys = commandKeyLabel("C", platform, defaultMessages.keyNames);
const applyKeys = platform === "mac" ? "⌘↵" : `${defaultMessages.keyNames.ctrl}+Enter`;

const root = document.getElementById("app");
if (!root) throw new Error("index.html has no #app root.");

const linkCodec = new MapLinkCodec();
const app = await startWebModeler(root, {
  notation: wardleyNotation,
  canvas: (chrome) =>
    new MapCanvas(chrome, {
      openRelativeLink: (address) =>
        app.shell.toast({ status: "danger", text: MapCanvas.relativeLinkMessage(address) }),
    }),
  startScreen: { ...START_SCREEN, komet: "/miragon-komet-blau.svg" },
  documentNoun: "map",
  newTitle: DEFAULT_MAP_TITLE,
  placeholderTitles: PLACEHOLDER_TITLES,
  fileTypes: MAP_FILE_TYPES,
  fileBase: "wardley-map",
  pictureBackground: PICTURE_BACKGROUND,
  legal: { links: [{ label: "GitHub", href: REPOSITORY_URL }] },
  menu: (started) => new WebMenu(started).menu(),
  link: {
    codec: linkCodec,
    // A damaged link stays in the address bar, to copy or report, until a document opens.
    keepsBrokenLink: true,
    copyRefusedAction: { label: "Show link", onSelect: (link) => dialogs.text.open("share", link) },
  },
  texts: {
    openFailed: (fileName, error) => MapFileReader.importErrorMessage(error, fileName),
    brokenLink: BROKEN_LINK_TEXT,
    linkNotCopied: "Couldn't copy the link.",
    linkNotCreated: "Couldn't create the share link. Try again.",
  },
  chrome: {
    // A new, empty map says how to start, as the VS Code editor does for an empty file.
    emptyHint: {},
    messages: { canvas: "Wardley map" },
  },
});
const { modeler } = app.canvas;

// The map's own dialogs and popovers in the chrome's root; they go with the diagram.
const dialogs = {
  title: createTitleDialog(app.shell, modeler),
  mapSize: createMapSizePopover(app.shell, modeler),
  axisLabels: createAxisLabelsPopover(app.shell, modeler),
  text: new TextDialogFactory(app.shell, {
    apply: (text) => app.openText(text),
    download: (text, mode) => app.exportText(WebMenu.mapTextExport(mode, () => text)),
    applyKeys,
    copyKeys,
  }).createAll(),
};
const input = new MapInput(window, linkCodec, {
  currentText: () => app.canvas.exportText(),
  openText: (text) => app.openText(text),
  showBrokenLink: () => app.shell.toast({ status: "danger", text: BROKEN_LINK_TEXT }),
  openTextDialog: () => dialogs.text.openDocument(),
  saveText: (text, mode) => app.exportText(WebMenu.mapTextExport(mode, () => text)),
  showShortcuts: () => new WebMenu(app).showShortcuts(),
  startScreenShown: () => app.shell.isEmptyStateShown(),
});
modeler.on("diagram.destroy", () => {
  input.detach();
  for (const dialog of Object.values(dialogs)) dialog.destroy();
});
// The checkbox and the entries explore mode disables; a toggle by key or palette runs no command.
modeler.on(EXPLORE_CHANGED, () => app.shell.menu.refresh());
modeler.on<LabelDeduplicatedEvent>("wardley.label.deduplicated", (event) => {
  app.shell.toast({
    status: "info",
    text: `“${event.requested}” already exists. Renamed to “${event.applied}”, because links refer to names.`,
  });
});

/** For the console and the e2e suite: the map's modeler, and the app once it started. */
Object.assign(globalThis, { __wardleyViewer: modeler, __wardleyApp: app });
