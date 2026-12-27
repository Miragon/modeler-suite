import * as vscode from "vscode";
import { businessModelCanvasNotation } from "@miragon/business-model-canvas-dsl/notation";
import { NotationDiagnostics } from "@miragon/modeler-shell/vscode/extension";

const DIAGNOSTIC_COLLECTION_NAME = "business-model-canvas";

/**
 * The collection behind the Problems view and the problems pill: the notation's findings, held
 * while a canvas's editor is open.
 */
export class CanvasDiagnostics extends NotationDiagnostics<
  vscode.Uri,
  vscode.Range,
  vscode.Diagnostic
> {
  constructor() {
    super(vscode, businessModelCanvasNotation, DIAGNOSTIC_COLLECTION_NAME);
  }
}
