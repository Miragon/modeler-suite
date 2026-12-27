import * as vscode from "vscode";
import { registerNewDocumentCommand } from "@miragon/modeler-shell/vscode/extension";
import { BoardEditor } from "./boardEditor.js";
import { BOARD_VIEW_TYPE } from "./boardEditorOptions.js";
import { BoardCommands } from "./commands.js";
import { BoardDiagnostics } from "./diagnostics.js";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";

const NEW_BOARD = {
  viewType: BOARD_VIEW_TYPE,
  title: "New Event Storming Board",
  saveLabel: "Create board",
  filters: { "Event Storming Board": ["storm"] },
  defaultFileName: "untitled.storm",
};

export function activate(context: vscode.ExtensionContext): void {
  const diagnostics = new BoardDiagnostics();
  const editors = new BoardEditor(diagnostics).register(context);
  context.subscriptions.push(
    diagnostics,
    editors,
    ...new BoardCommands(editors).register(),
    registerNewDocumentCommand(vscode, "eventStorming.newBoard", {
      ...NEW_BOARD,
      text: eventStormingNotation.newModelText("New board"),
    }),
    registerNewDocumentCommand(vscode, "eventStorming.newBoardFromExample", {
      ...NEW_BOARD,
      text: eventStormingNotation.exampleText,
    }),
  );
}

export function deactivate(): void {
  /* nothing to do — all resources are tied to context.subscriptions */
}
