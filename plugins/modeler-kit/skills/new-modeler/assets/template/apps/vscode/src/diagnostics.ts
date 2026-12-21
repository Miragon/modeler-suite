import * as vscode from 'vscode';
import { NotationDiagnostics } from '@miragon/modeler-shell/vscode/extension';
import { diagramNotation } from '@miragon/__NOTATION__-dsl/notation';

export const DIAGNOSTIC_SOURCE = '__NOTATION__';

/**
 * The `__NOTATION__` collection behind the Problems view and the problems pill: the notation's
 * findings. Lines the parser keeps without understanding are warnings, so the canvas stays
 * editable (guide §13.5: a document with a model has problems, not an invalid file); a document
 * the canvas cannot show at all (two nodes with one id) is an error, and the webview locks the
 * canvas. It holds a diagram's findings from the moment its editor opens until it closes.
 */
export class DiagramDiagnostics extends NotationDiagnostics<
  vscode.Uri,
  vscode.Range,
  vscode.Diagnostic
> {
  constructor() {
    super(vscode, diagramNotation, DIAGNOSTIC_SOURCE);
  }
}
