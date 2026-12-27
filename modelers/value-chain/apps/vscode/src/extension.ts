import * as vscode from "vscode";
import { registerNewDocumentCommand } from "@miragon/modeler-shell/vscode/extension";
import { DIAGRAM_VIEW_TYPE, DiagramEditor } from "./diagramEditor.js";
import { BLANK_DOCUMENT_NAME } from "@miragon/value-chain-schema-model";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";

const NEW_DIAGRAM = {
  viewType: DIAGRAM_VIEW_TYPE,
  title: "New Value Chain Diagram",
  saveLabel: "Create diagram",
  filters: { "Value Chain Diagram": ["vc.json", "vc"] },
  defaultFileName: "value-chain.vc.json",
  // The diagram editor claims only *.vc and *.vc.json, and a save dialog may append only the last
  // extension of a filter: `chain.json` becomes `chain.vc.json`.
  targetPath: (chosenPath: string) =>
    /\.vc(\.json)?$/i.test(chosenPath)
      ? chosenPath
      : `${chosenPath.replace(/\.json$/i, "")}.vc.json`,
};

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    new DiagramEditor(context).register(),
    registerNewDocumentCommand(vscode, "valueChain.newDiagram", {
      ...NEW_DIAGRAM,
      text: valueChainNotation.newModelText(BLANK_DOCUMENT_NAME),
    }),
    registerNewDocumentCommand(vscode, "valueChain.newDiagramFromExample", {
      ...NEW_DIAGRAM,
      text: valueChainNotation.exampleText,
    }),
  );
}

export function deactivate(): void {}
