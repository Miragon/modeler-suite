import * as vscode from "vscode";
import { registerNewDocumentCommand } from "@miragon/modeler-shell/vscode/extension";
import { CmPngEditorProvider } from "./CmPngEditorProvider.js";
import { ActivePanels, ContextMapCommands } from "./commands.js";
import { MapDiagnostics, PNG_DIAGNOSTIC_COLLECTION_NAME } from "./diagnostics.js";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";
import { CmlImport } from "./importCml.js";
import { MapEditor } from "./mapEditor.js";
import { MAP_VIEW_TYPE, NEW_MAP_TEXT } from "./mapEditorOptions.js";

const NEW_DIAGRAM = {
  viewType: MAP_VIEW_TYPE,
  title: "New Context Maps Diagram",
  saveLabel: "Create diagram",
  filters: { "Context Maps": ["cm", "cm.json"] },
  defaultFileName: "context-map.cm",
};

/**
 * A new, embedded PNG diagram (`*.cm.png`) for the PNG editor. The file starts as a 0-byte
 * placeholder, since only the webview renders, and is "dirty" at once: a Cmd+S materializes the
 * rendered PNG with the embedded document.
 */
const NEW_PNG_DIAGRAM = {
  viewType: CmPngEditorProvider.viewType,
  text: "",
  title: "New Context Maps Diagram (embedded PNG)",
  saveLabel: "Create diagram",
  filters: { "Context Maps (PNG)": ["png"] },
  defaultFileName: "context-map.cm.png",
  // The PNG editor claims only *.cm.png.
  targetPath: (chosenPath: string) =>
    /\.cm\.png$/i.test(chosenPath) ? chosenPath : `${chosenPath.replace(/\.png$/i, "")}.cm.png`,
};

export function activate(context: vscode.ExtensionContext): void {
  const panels = new ActivePanels();
  const mapDiagnostics = new MapDiagnostics();
  const pngDiagnostics = vscode.languages.createDiagnosticCollection(
    PNG_DIAGNOSTIC_COLLECTION_NAME,
  );
  context.subscriptions.push(
    mapDiagnostics,
    pngDiagnostics,
    new MapEditor(panels, mapDiagnostics).register(context),
    CmPngEditorProvider.register(context, panels, pngDiagnostics),
    ...new ContextMapCommands(panels).register(),
    registerNewDocumentCommand(vscode, "contextMaps.newDiagram", {
      ...NEW_DIAGRAM,
      text: NEW_MAP_TEXT,
    }),
    registerNewDocumentCommand(vscode, "contextMaps.newFromExample", {
      ...NEW_DIAGRAM,
      text: contextMapsNotation.exampleText,
    }),
    registerNewDocumentCommand(vscode, "contextMaps.newPngDiagram", NEW_PNG_DIAGRAM),
    vscode.commands.registerCommand("contextMaps.newFromCml", () => CmlImport.newDiagram()),
  );
}

export function deactivate(): void {
  /* nothing to do — all resources are tied to context.subscriptions */
}
