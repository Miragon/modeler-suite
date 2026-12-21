// Geist and Geist Mono (Miragon's typefaces, SIL OFL), self-hosted: no font CDN (offline, GDPR).
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
// The chrome's stylesheet comes last.
import "@miragon/value-chain-renderer/assets/value-chain.css";
import "@miragon/modeler-shell/shell.css";
import { diagramMenu, diagramShortcuts } from "@miragon/value-chain-renderer";
import { BLANK_DOCUMENT_NAME } from "@miragon/value-chain-schema-model";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";
import { startWebModeler, type TextExport } from "@miragon/modeler-shell/web";
import { DiagramCanvas, PICTURE_BACKGROUND } from "./diagram-canvas.js";
import { DiagramLinkCodec } from "./diagram-text.js";
import { BrowserDocumentStore } from "./storage.js";

const REPOSITORY_URL = "https://github.com/Miragon/modeler-suite/tree/main/modelers/value-chain";

/** Cmd/Ctrl+S and the Export menu's JSON entry: the canonical document. */
const JSON_DOCUMENT: TextExport = {
  suffix: ".vc.json",
  mimeType: "application/json",
  text: () => app.canvas.exportText(),
};

const root = document.getElementById("app");
if (!root) throw new Error("index.html has no #app root.");

const app = await startWebModeler(root, {
  notation: valueChainNotation,
  canvas: (chrome) => new DiagramCanvas(chrome),
  startScreen: __START_SCREEN__,
  documentNoun: "diagram",
  newTitle: BLANK_DOCUMENT_NAME,
  placeholderTitles: ["Untitled value chain"],
  // The MIME type decides during a drag, the extension at the drop (guide §9); a .vc file has none.
  fileTypes: [".vc", ".json", "application/json"],
  fileBase: "value-chain",
  pictureBackground: PICTURE_BACKGROUND,
  legal: { links: [{ label: "GitHub", href: REPOSITORY_URL }] },
  menu: (webApp) =>
    diagramMenu({
      exports: {
        png: { onSelect: () => void webApp.exportPicture("png") },
        svg: { onSelect: () => void webApp.exportPicture("svg") },
        json: { onSelect: () => webApp.exportText(), shortcut: webApp.saveShortcut },
      },
      showKeyboardShortcuts: () =>
        webApp.shell.showShortcutsDialog(diagramShortcuts(webApp.shell, { fileKeys: true })),
    }),
  saveAs: JSON_DOCUMENT,
  // The address holds a link only from Share on, while it holds the diagram on the canvas.
  link: { codec: new DiagramLinkCodec(), following: "until-change" },
  store: new BrowserDocumentStore(localStorage),
  texts: {
    openFailed: (fileName) =>
      `Couldn't read “${fileName}”. Check that it contains a valid value chain diagram.`,
  },
  // Guide §8: the empty-file hint without "Insert example"; "Show example" opens the example.
  chrome: { emptyHint: {}, messages: { canvas: "Value chain diagram" } },
});

/** For the console and the e2e suite: the app's parts and its teardown, once it started. */
Object.assign(globalThis, {
  __valueChainApp: {
    ready: app.ready,
    shell: app.shell,
    modeler: app.canvas.collaborative,
    connection: app.connection,
    destroy: () => app.destroy(),
  },
});
