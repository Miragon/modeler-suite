import * as vscode from "vscode";
import { registerNewDocumentCommand } from "@miragon/modeler-shell/vscode/extension";
import { NEW_DIAGRAM_COMMAND, NEW_DIAGRAM_FROM_EXAMPLE_COMMAND } from "./commands.js";
import { DefaultEditor } from "./defaultEditor.js";
import { C4Diagnostics } from "./diagnostics.js";
import { C4DiagramEditor } from "./diagramEditor.js";
import { DIAGRAM_VIEW_TYPE } from "./diagramEditorOptions.js";
import { c4Notation } from "@miragon/c4-dsl/notation";
import { LikeC4 } from "./likeC4.js";

/** The save dialog of New Empty C4 Diagram and New C4 Diagram from Example (guide §13.5). */
const NEW_DIAGRAM = {
  viewType: DIAGRAM_VIEW_TYPE,
  title: "New C4 Diagram",
  saveLabel: "Create diagram",
  filters: { "Structurizr DSL": ["c4", "dsl"] },
  defaultFileName: "workspace.c4",
  // A save dialog that appends no extension (Linux) would leave a file no C4 editor claims.
  targetPath: (chosenPath: string) =>
    /\.(?:c4|dsl)$/i.test(chosenPath) ? chosenPath : `${chosenPath}.c4`,
};

export function activate(context: vscode.ExtensionContext): void {
  const diagnostics = new C4Diagnostics();
  context.subscriptions.push(
    diagnostics,
    new C4DiagramEditor(context, diagnostics).register(),
    registerNewDocumentCommand(vscode, NEW_DIAGRAM_COMMAND, {
      ...NEW_DIAGRAM,
      text: c4Notation.newModelText(""),
    }),
    registerNewDocumentCommand(vscode, NEW_DIAGRAM_FROM_EXAMPLE_COMMAND, {
      ...NEW_DIAGRAM,
      text: c4Notation.exampleText,
    }),
    DefaultEditor.forWorkspaceDsl().registerUseForWorkspaceDslCommand(),
    LikeC4.registerLanguageCorrection(),
  );
}

export function deactivate(): void {
  // Everything is tied to context.subscriptions.
}
