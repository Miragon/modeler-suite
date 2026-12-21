// Geist and Geist Mono (Miragon's typefaces, SIL OFL), self-hosted: no font CDN (offline, GDPR).
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
// The renderer's stylesheet brings the vendored tokens, diagram-js.css and the canvas mapping; the
// chrome's stylesheet comes last.
import "@miragon/business-model-canvas-renderer/assets/business-model-canvas.css";
import "@miragon/modeler-shell/shell.css";
import {
  NEW_CANVAS_TITLE,
  businessModelCanvasNotation,
} from "@miragon/business-model-canvas-dsl/notation";
import { startWebModeler } from "@miragon/modeler-shell/web";
import { BrowserCanvasStore, CanvasLinkCodec } from "./documents.js";
import { BusinessModelWebCanvas, PICTURE_BACKGROUND } from "./web-canvas.js";

const REPOSITORY_URL =
  "https://github.com/Miragon/modeler-suite/tree/main/modelers/business-model-canvas";

const root = document.getElementById("app");
if (!root) throw new Error("index.html has no #app root.");

const app = await startWebModeler(root, {
  notation: businessModelCanvasNotation,
  canvas: (chrome) => new BusinessModelWebCanvas(chrome),
  startScreen: __START_SCREEN__,
  documentNoun: "canvas",
  newTitle: NEW_CANVAS_TITLE,
  placeholderTitles: ["Untitled canvas"],
  // The MIME type decides during a drag, the extension at the drop (guide §9); a .bmc file has none.
  fileTypes: [".bmc", ".txt", "text/plain"],
  fileBase: "canvas",
  pictureBackground: PICTURE_BACKGROUND,
  // The canvas's attribution is the line under every canvas and in every export, once.
  legal: { links: [{ label: "GitHub", href: REPOSITORY_URL }] },
  menu: (started) => started.canvas.menu(started),
  // The address shows a link while it holds the canvas on the page: after Share or a link opened.
  link: { codec: new CanvasLinkCodec(), following: "until-change" },
  store: new BrowserCanvasStore(() => localStorage, __STORED_DOCUMENT_KEY__),
  texts: {
    storedUnreadable:
      "Couldn't restore the canvas of your last visit. Start a new canvas or open a file.",
  },
  // No empty-file hint: every empty block of the canvas carries its own.
  chrome: { legend: { render: () => undefined }, inspector: { label: "Notes" } },
});
app.canvas.connectChrome(app.shell);

/** For the console and the e2e suite: the app's parts and its teardown, once it started. */
Object.assign(globalThis, {
  __businessModelCanvasApp: {
    ready: true,
    shell: app.shell,
    modeler: app.canvas.modeler,
    connection: app.connection,
    destroy: () => app.destroy(),
  },
});
