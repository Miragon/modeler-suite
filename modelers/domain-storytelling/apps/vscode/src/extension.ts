import * as vscode from "vscode";
import { registerNewDocumentCommand } from "@miragon/modeler-shell/vscode/extension";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { DIAGRAM_VIEW_TYPE, DiagramEditor } from "./diagramEditor.js";

const NEW_STORY = {
  viewType: DIAGRAM_VIEW_TYPE,
  title: "New Domain Story",
  saveLabel: "Create story",
  filters: { "Domain Story": ["egn"] },
  defaultFileName: "domain-story.egn",
  // The story editor claims only *.egn, and a save dialog need not append the filter's extension:
  // `story` and `story.json` (an EGN file is JSON) become `story.egn`.
  targetPath: (chosenPath: string) =>
    /\.egn$/i.test(chosenPath) ? chosenPath : `${chosenPath.replace(/\.json$/i, "")}.egn`,
};

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    new DiagramEditor(context).register(),
    registerNewDocumentCommand(vscode, "domainStorytelling.newDiagram", {
      ...NEW_STORY,
      text: domainStorytellingNotation.newModelText(""),
    }),
    registerNewDocumentCommand(vscode, "domainStorytelling.newDiagramFromExample", {
      ...NEW_STORY,
      text: domainStorytellingNotation.exampleText,
    }),
  );
}

export function deactivate(): void {}
