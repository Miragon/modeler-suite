// Geist and Geist Mono (Miragon's typefaces, SIL OFL), self-hosted: no font CDN (offline, GDPR).
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
// The production build drops the renderer entry's own side-effect import; the chrome's comes last.
import "@miragon/context-maps-renderer/assets/context-maps.css";
import "@miragon/modeler-shell/shell.css";
import { contextMapMenu, contextMapShortcuts, renderLegend } from "@miragon/context-maps-renderer";
import { serializeCml } from "@miragon/context-maps-cml";
import { emptyDocument } from "@miragon/context-maps-schema-model";
import { startWebModeler, type TextExport } from "@miragon/modeler-shell/web";
import { CML_SUFFIX, MapCanvas, PICTURE_BACKGROUND } from "./map-canvas.js";
import { CONTEXT_MAPS_WEB_NOTATION } from "./map-findings.js";
import { MAX_HASH_LENGTH, MapLinkCodec } from "./map-link.js";
import { BrowserMapStore } from "./map-store.js";
import { LegendPreference } from "./preferences.js";

const REPOSITORY_URL = "https://github.com/Miragon/modeler-suite/tree/main/modelers/context-maps";
const UNREADABLE_COPY_TEXT =
  "Couldn't open the map saved in this browser. The next map you start or open replaces it.";

/** Cmd/Ctrl+S and "Export as JSON": the canonical `.cm.json` text, as the VS Code editor saves it. */
const JSON_MAP: TextExport = {
  suffix: ".cm.json",
  mimeType: "application/json",
  text: () => app.canvas.exportText(),
};

/** "Export as CML": Context Mapper's language, for the wider strategic-DDD tooling. */
const CML_MAP: TextExport = {
  suffix: CML_SUFFIX,
  mimeType: "text/plain;charset=utf-8",
  text: () => serializeCml(app.canvas.modeler.exportDocument()),
};

const root = document.getElementById("app");
if (!root) throw new Error("index.html has no #app root.");

const codec = new MapLinkCodec();
const store = new BrowserMapStore(() => window.localStorage);
const legendPreference = new LegendPreference();
const app = await startWebModeler(root, {
  notation: CONTEXT_MAPS_WEB_NOTATION,
  canvas: (chrome) => new MapCanvas(chrome),
  startScreen: {
    ...__START_SCREEN__,
    komet: `${import.meta.env.BASE_URL}miragon-komet-blau.svg`,
  },
  documentNoun: "map",
  newTitle: emptyDocument().title,
  fileTypes: [".cm", ".json", "application/json"],
  importFileTypes: [CML_SUFFIX],
  fileBase: "untitled-context-map",
  pictureBackground: PICTURE_BACKGROUND,
  legal: { links: [{ label: "GitHub", href: REPOSITORY_URL }] },
  menu: (started) =>
    contextMapMenu({
      exports: {
        png: { onSelect: () => void started.exportPicture("png") },
        svg: { onSelect: () => void started.exportPicture("svg") },
        json: { onSelect: () => started.exportText(), shortcut: started.saveShortcut },
        cml: { onSelect: () => started.exportText(CML_MAP) },
      },
      showKeyboardShortcuts: () =>
        started.shell.showShortcutsDialog(contextMapShortcuts(started.shell, { fileKeys: true })),
      editTitle: () => started.canvas.openTitleDialog(started.shell),
    }),
  saveAs: JSON_MAP,
  link: { codec, longestHash: MAX_HASH_LENGTH },
  store,
  // What a CML import skipped stays until the next map; the map's own findings follow each edit.
  problems: "import-and-live",
  texts: {
    openFailed: (fileName) =>
      fileName.toLowerCase().endsWith(CML_SUFFIX)
        ? `Couldn't import “${fileName}”. Check that it contains a Context Mapper context map.`
        : `Couldn't read “${fileName}”. Check that it contains a valid context map.`,
    storeRefused:
      "Couldn't autosave: the browser storage is full. Export the map as JSON to keep it.",
  },
  chrome: {
    // The rows come after the start, which hands out the chrome tooltip they explain themselves in.
    legend: {
      render: () => undefined,
      open: legendPreference.read(),
      onToggle: (open) => legendPreference.write(open),
    },
    messages: { canvas: "Context map" },
    // Guide §8: no "Insert example", as the File group's "Show example" opens it.
    emptyHint: {},
  },
});
if (app.shell.legend) renderLegend(app.shell.legend.body, { tooltip: app.shell.tooltip });
// A kept map this version cannot open is an error the user should see, not a passing warning.
if (store.lostDocument && app.shell.isEmptyStateShown()) {
  app.shell.toast({ status: "danger", text: UNREADABLE_COPY_TEXT });
}

/** For the console and the e2e suite: the map's modeler, and the app once it started. */
Object.assign(globalThis, { __cmModeler: app.canvas.modeler, __contextMapsApp: app });
