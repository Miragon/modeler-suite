import * as vscode from "vscode";
import { registerNewDocumentCommand } from "@miragon/modeler-shell/vscode/extension";
import { DIAGRAM_VIEW_TYPE, DiagramEditor } from "./diagramEditor.js";
import {
  NEW_CANVAS_TITLE,
  businessModelCanvasNotation,
} from "@miragon/business-model-canvas-dsl/notation";

const EXAMPLE_DOCUMENT = businessModelCanvasNotation.exampleText;
const EMPTY_DOCUMENT = businessModelCanvasNotation.newModelText(NEW_CANVAS_TITLE);

const NEW_CANVAS = {
  viewType: DIAGRAM_VIEW_TYPE,
  title: "New Business Model Canvas",
  saveLabel: "Create canvas",
  filters: { "Business Model Canvas": ["bmc"] },
  defaultFileName: "canvas.bmc",
  targetPath: (chosenPath: string) =>
    /\.bmc$/i.test(chosenPath) ? chosenPath : `${chosenPath}.bmc`,
};

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    new DiagramEditor(context).register(),
    registerNewDocumentCommand(vscode, "businessModelCanvas.newDiagram", {
      ...NEW_CANVAS,
      text: EMPTY_DOCUMENT,
    }),
    registerNewDocumentCommand(vscode, "businessModelCanvas.newDiagramFromExample", {
      ...NEW_CANVAS,
      text: EXAMPLE_DOCUMENT,
    }),
  );
}

export function deactivate(): void {
  /* nothing to do — all resources are tied to context.subscriptions */
}
