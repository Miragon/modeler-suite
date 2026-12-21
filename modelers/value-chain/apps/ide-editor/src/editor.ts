// First: the schema model builds its Zod schemas on import, and a webview's CSP forbids the eval
// Zod would probe for.
import "./zod-jitless.js";
import {
  COLORS,
  createCollaborativeModeler,
  diagramMenu,
  diagramShortcuts,
  type CollaborativeValueChainModeler,
  type VcBounds,
  type VcReadOnly,
} from "@miragon/value-chain-renderer";
import { documentFromText, serializeDocument } from "@miragon/value-chain-schema-model";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";
import type { IdeEditorDefinition } from "@miragon/modeler-shell/ide";
import { svgToPng } from "@miragon/modeler-shell/export";
import { GEIST_FACES } from "./geist.js";

class DocumentText {
  constructor(private readonly text: string) {}

  /** Undefined while the text is invalid. */
  canonical(): string | undefined {
    try {
      return serializeDocument(documentFromText(this.text));
    } catch {
      return undefined;
    }
  }
}

/** The diagram as the IDE editor of VS Code and Orca; the shell fits it, the modeler does not. */
export const diagramEditor: IdeEditorDefinition<CollaborativeValueChainModeler> = {
  name: "value chain diagram",
  themes: valueChainNotation.themes,
  createModeler: ({ additionalModules, undoRedoKeys, freeRectCenter }) =>
    createCollaborativeModeler({
      additionalModules,
      undoRedoKeys,
      freeArea: { center: freeRectCenter },
      fitOnImport: false,
    }),
  setCanvasReadOnly: (modeler, readOnly) =>
    modeler.diagram.get<VcReadOnly>("vcReadOnly").setReadOnly(readOnly),
  isEmpty: (modeler) => modeler.diagram.get<VcBounds>("vcBounds").isEmpty(),
  menu: (context) =>
    diagramMenu({
      exports: { png: context.exportAction("png"), svg: context.exportAction("svg") },
      showKeyboardShortcuts: () =>
        void context.shell.showShortcutsDialog(diagramShortcuts(context.shell)),
    }),
  sameText: (text, exported) => new DocumentText(text).canonical() === exported,
  // The document's own text while the canvas shows the same diagram, so its formatting stays.
  exportText: (modeler, reconciledText) => {
    const text = modeler.exportText();
    return new DocumentText(reconciledText).canonical() === text ? reconciledText : text;
  },
  exports: {
    png: {
      suggestedName: "value-chain.png",
      mimeType: "image/png",
      failure: "Couldn't export the diagram as PNG. Try again, or export it as SVG.",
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
      suggestedName: "value-chain.svg",
      mimeType: "image/svg+xml",
      failure: "Couldn't export the diagram as SVG. Try again.",
      picture: true,
      produce: (modeler) => ({ data: modeler.diagram.saveSVG().svg }),
    },
  },
  withExampleInserted: valueChainNotation.withExampleInserted,
};
