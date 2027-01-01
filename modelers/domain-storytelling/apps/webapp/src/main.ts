/*! The Domain Storytelling Modeler bundles egon-core (https://github.com/Miragon/egon-core),
 * Miragon's core of egon.io. @license GPL-3.0-or-later; see LICENSE.txt and THIRD_PARTY_NOTICES.txt
 * beside this page. */
// Geist and Geist Mono (Miragon's typefaces, SIL OFL), self-hosted: no font CDN (offline, GDPR).
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
// The renderer's stylesheet brings the vendored tokens, egon-core's sheet and the canvas mapping;
// the chrome's stylesheet comes last.
import "@miragon/domain-storytelling-renderer/style.css";
import "@miragon/modeler-shell/shell.css";
import { diagramMenu, diagramShortcuts } from "@miragon/domain-storytelling-renderer";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { openShellDialog } from "@miragon/modeler-shell";
import { startWebModeler, type TextExport } from "@miragon/modeler-shell/web";
import { BrowserDocumentStore } from "./storage.js";
import { PICTURE_BACKGROUND, StoryCanvas } from "./story-canvas.js";
import { StoryLinkCodec } from "./story-text.js";

const REPOSITORY_URL =
  "https://github.com/Miragon/modeler-suite/tree/main/modelers/domain-storytelling";
const LICENSE_URL =
  "https://github.com/Miragon/modeler-suite/blob/main/modelers/domain-storytelling/LICENSE";

/** Cmd/Ctrl+S and the Export menu's EGN entry: the canonical story. */
const EGN_FILE: TextExport = {
  suffix: ".egn",
  mimeType: "application/json",
  text: () => app.canvas.exportText(),
};

const root = document.getElementById("app");
if (!root) throw new Error("index.html has no #app root.");

const app = await startWebModeler(root, {
  notation: domainStorytellingNotation,
  canvas: (chrome) => new StoryCanvas(chrome),
  startScreen: __START_SCREEN__,
  documentNoun: "story",
  newTitle: "",
  placeholderTitles: ["New domain story", "Untitled domain story"],
  // The MIME type decides during a drag, the extension at the drop (guide §9); an .egn file has
  // none. egon.io's older exports are .dst files, which egon-core still reads.
  fileTypes: [".egn", ".dst", ".json", "application/json"],
  fileBase: "domain-story",
  pictureBackground: PICTURE_BACKGROUND,
  legal: {
    links: [
      { label: "GitHub", href: REPOSITORY_URL },
      { label: "License (GPL-3.0)", href: LICENSE_URL },
    ],
  },
  menu: (webApp) =>
    diagramMenu({
      model: {
        replay: {
          isPossible: () => webApp.canvas.collaborative.replay.isPossible(),
          isRunning: () => webApp.canvas.collaborative.replay.isRunning(),
          start: () => webApp.canvas.collaborative.replay.start(webApp.shell),
          stop: () => webApp.canvas.collaborative.replay.stop(),
        },
        showStoryProperties: () =>
          webApp.canvas.collaborative.showStoryProperties({
            container: webApp.shell.root,
            openDialog: openShellDialog,
          }),
        showStoryIcons: () =>
          webApp.canvas.collaborative.showStoryIcons({
            container: webApp.shell.root,
            openDialog: openShellDialog,
          }),
      },
      exports: {
        png: { onSelect: () => void webApp.exportPicture("png") },
        svg: { onSelect: () => void webApp.exportPicture("svg") },
        egn: { onSelect: () => webApp.exportText(), shortcut: webApp.saveShortcut },
      },
      showKeyboardShortcuts: () =>
        webApp.shell.showShortcutsDialog(diagramShortcuts(webApp.shell, { fileKeys: true })),
    }),
  saveAs: EGN_FILE,
  // The address holds a link only from Share on, while it holds the story on the canvas.
  link: { codec: new StoryLinkCodec(), following: "until-change" },
  store: new BrowserDocumentStore(localStorage),
  texts: {
    openFailed: (fileName) =>
      `Couldn't read “${fileName}”. Check that it contains a valid domain story.`,
  },
  // Guide §8: the empty-file hint without "Insert example"; "Show example" opens the example.
  chrome: { emptyHint: {}, messages: { canvas: "Domain story" } },
});

/** For the console and the e2e suite: the app's parts and its teardown, once it started. */
Object.assign(globalThis, {
  __domainStorytellingApp: {
    ready: app.ready,
    shell: app.shell,
    modeler: app.canvas.collaborative,
    connection: app.connection,
    destroy: () => app.destroy(),
  },
});
