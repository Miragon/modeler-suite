// First: Zod runs without eval before any schema of the canvas is built (the webview's CSP).
import "./zod-jitless.js";
import { readText, serializeText } from "@miragon/business-model-canvas-dsl";
import {
  COLORS,
  THEMES,
  renderLegend,
  createCollaborativeModeler,
  diagramMenu,
  diagramShortcuts,
  type CollaborativeDiagram,
  type ContentBounds,
  type ReadOnly,
} from "@miragon/business-model-canvas-renderer";
import type { IdeEditorDefinition } from "@miragon/modeler-shell/ide";
import { svgToPng } from "@miragon/modeler-shell/export";
import { canvasChromeModule, type CanvasChrome } from "./canvas-chrome.js";
import { GEIST_FACES } from "./geist.js";

/**
 * The services of a mounted modeler the editor reads.
 */
class ModelerServices {
  constructor(private readonly modeler: CollaborativeDiagram) {}

  service<T>(name: string): T {
    return this.modeler.diagram.get<T>(name);
  }

  chrome(): CanvasChrome {
    return this.service<CanvasChrome>("canvasChrome");
  }
}

/**
 * Whether a document text and the canvas's export show the same canvas.
 */
class CanvasTexts {
  readonly #text: string;
  readonly #exported: string;

  constructor(text: string, exported: string) {
    this.#text = text;
    this.#exported = exported;
  }

  same(): boolean {
    return (
      CanvasTexts.#normalized(this.#text) === CanvasTexts.#normalized(this.#exported) ||
      CanvasTexts.#canonical(this.#text) === this.#exported
    );
  }

  /** Line endings and trailing whitespace are no change of the canvas. */
  static #normalized(text: string): string {
    return text
      .split(/\r\n|\n|\r/)
      .map((line) => line.trimEnd())
      .join("\n")
      .trimEnd();
  }

  /** The canonical form of a document text, or undefined while it is invalid. */
  static #canonical(text: string): string | undefined {
    try {
      return serializeText(readText(text).document);
    } catch {
      return undefined;
    }
  }
}

/**
 * The Business Model Canvas as an IDE editor, shared by the VS Code webview and the Orca editor.
 * The shell fits the content into the free area itself, so the modeler's own fit is off.
 */
export const canvasEditor: IdeEditorDefinition<CollaborativeDiagram> = {
  name: "business model canvas",
  themes: THEMES,
  createModeler: ({ additionalModules, undoRedoKeys, freeRectCenter }) =>
    createCollaborativeModeler({
      additionalModules: [...additionalModules, canvasChromeModule],
      undoRedoKeys,
      freeArea: { center: freeRectCenter },
      fitOnImport: false,
    }),
  setCanvasReadOnly: (modeler, readOnly) =>
    new ModelerServices(modeler).service<ReadOnly>("readOnly").setReadOnly(readOnly),
  isEmpty: (modeler) =>
    new ModelerServices(modeler).service<ContentBounds>("contentBounds").isEmpty(),
  menu: (context) => {
    const chrome = new ModelerServices(context.modeler).chrome();
    return diagramMenu({
      model: chrome.modelActions(() => context.shell.root),
      exports: { png: context.exportAction("png"), svg: context.exportAction("svg") },
      showKeyboardShortcuts: () =>
        void context.shell.showShortcutsDialog(diagramShortcuts(context.shell)),
      notes: { isOpen: () => chrome.notesOpen(), toggle: () => chrome.toggleNotes() },
    });
  },
  sameText: (text, exported) => new CanvasTexts(text, exported).same(),
  // The document's own text while the canvas shows the same canvas, so its formatting stays.
  exportText: (modeler, reconciledText) => {
    const text = modeler.exportText();
    return new CanvasTexts(reconciledText, text).same() ? reconciledText : text;
  },
  exports: {
    png: {
      suggestedName: "canvas.png",
      mimeType: "image/png",
      failure: "Couldn't export the canvas as PNG. Try again, or export it as SVG.",
      picture: true,
      async produce(modeler) {
        let fontFallback = false;
        const { svg } = modeler.diagram.saveSVG();
        const png = await svgToPng(svg, {
          background: COLORS.surround,
          fonts: GEIST_FACES,
          onFontFallback: () => {
            fontFallback = true;
          },
        });
        return { data: png, fontFallback };
      },
    },
    svg: {
      suggestedName: "canvas.svg",
      mimeType: "image/svg+xml",
      failure: "Couldn't export the canvas as SVG. Try again.",
      picture: true,
      produce: async (modeler) => ({ data: modeler.diagram.saveSVG().svg }),
    },
  },
  shellOptions: (_modeler, host) => ({
    legend: {
      render: () => undefined,
      open: host.state.legendOpen,
      onToggle: (open) => host.state.writeLegendOpen(open),
    },
    inspector: { label: "Notes" },
    // No empty-file hint: every empty block of the canvas carries its own.
    emptyHint: undefined,
  }),
  afterMount({ shell, modeler }) {
    if (shell.legend) renderLegend(shell.legend.body);
    const chrome = new ModelerServices(modeler).chrome();
    if (shell.inspector) chrome.connectNotes(shell.inspector);
    return () => chrome.disconnect();
  },
};
