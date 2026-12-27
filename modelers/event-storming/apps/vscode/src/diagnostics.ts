import * as vscode from "vscode";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";
import { NotationDiagnostics } from "@miragon/modeler-shell/vscode/extension";

const DIAGNOSTIC_COLLECTION_NAME = "event-storming";

/**
 * The `event-storming` collection behind the Problems view and the problems pill: the notation's
 * findings, which are warnings, never errors, since the lenient parser keeps a line it cannot read
 * and the canvas stays editable (guide §13.5: diagnostics with a model are problems, not an
 * invalid file). It holds a board's findings from the moment its board editor opens until it
 * closes; a `.storm` file open only as text has none.
 */
export class BoardDiagnostics extends NotationDiagnostics<
  vscode.Uri,
  vscode.Range,
  vscode.Diagnostic
> {
  constructor() {
    super(vscode, eventStormingNotation, DIAGNOSTIC_COLLECTION_NAME);
  }
}
