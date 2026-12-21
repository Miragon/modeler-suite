import * as vscode from "vscode";
import { NotationDiagnostics } from "@miragon/modeler-shell/vscode/extension";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";

const DIAGNOSTIC_COLLECTION_NAME = "value-chain";

/**
 * The Problems view's `value-chain` collection: each finding an error, since it keeps the file from
 * opening on the canvas (guide §13.5), held while the diagram's editor is open.
 */
export class DiagramDiagnostics extends NotationDiagnostics<
  vscode.Uri,
  vscode.Range,
  vscode.Diagnostic
> {
  constructor() {
    super(vscode, valueChainNotation, DIAGNOSTIC_COLLECTION_NAME);
  }
}
