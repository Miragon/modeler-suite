import * as vscode from "vscode";
import { registerNewDocumentCommand } from "@miragon/modeler-shell/vscode/extension";
import { PNG_VIEW_TYPE, TopologyCommands } from "./commands.js";
import { EmbeddedTopologyDiagnostics, TopologyDiagnostics } from "./diagnostics.js";
import { TopologyDiagramEditor } from "./diagramEditor.js";
import { DIAGRAM_VIEW_TYPE, EMPTY_DIAGRAM } from "./diagramEditorOptions.js";
import { DiagramPanels } from "./diagramPanels.js";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";
import { TtPngEditorProvider } from "./TtPngEditorProvider.js";

const NEW_DIAGRAM = {
  viewType: DIAGRAM_VIEW_TYPE,
  title: "New Team Topologies Diagram",
  saveLabel: "Create diagram",
  filters: { "Team Topologies": ["tt", "ttm.json"] },
  defaultFileName: "team-topology.tt",
};

/** A new `*.tt.png` starts as an empty placeholder, dirty at once: only the webview renders. */
const NEW_PNG_DIAGRAM = {
  viewType: PNG_VIEW_TYPE,
  text: "",
  title: "New Team Topologies Diagram (embedded PNG)",
  saveLabel: "Create diagram",
  filters: { "Team Topologies (PNG)": ["png"] },
  defaultFileName: "team-topology.tt.png",
  targetPath: (chosenPath: string) =>
    /\.(tt|ttm)\.png$/i.test(chosenPath)
      ? chosenPath
      : `${chosenPath.replace(/\.png$/i, "")}.tt.png`,
};

export function activate(context: vscode.ExtensionContext): void {
  const diagnostics = new TopologyDiagnostics();
  const embeddedDiagnostics = new EmbeddedTopologyDiagnostics();
  const textDiagrams = new TopologyDiagramEditor(context, diagnostics).register();
  const panels = new DiagramPanels(context.extensionUri, textDiagrams);
  context.subscriptions.push(
    diagnostics,
    embeddedDiagnostics,
    textDiagrams,
    TtPngEditorProvider.register(panels, embeddedDiagnostics),
    ...new TopologyCommands(panels).register(),
    registerNewDocumentCommand(vscode, "teamTopologies.newDiagram", {
      ...NEW_DIAGRAM,
      text: EMPTY_DIAGRAM,
    }),
    registerNewDocumentCommand(vscode, "teamTopologies.newFromExample", {
      ...NEW_DIAGRAM,
      text: teamTopologiesNotation.exampleText,
    }),
    registerNewDocumentCommand(vscode, "teamTopologies.newPngDiagram", NEW_PNG_DIAGRAM),
  );
}

export function deactivate(): void {
  /* nothing to do — all resources are tied to context.subscriptions */
}
