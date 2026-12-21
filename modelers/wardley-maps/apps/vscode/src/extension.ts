import * as vscode from "vscode";
import { registerNewDocumentCommand } from "@miragon/modeler-shell/vscode/extension";
import { MapEditor, MAP_VIEW_TYPE } from "./mapEditor.js";
import { WardleyDiagnostics } from "./diagnostics.js";
import { EditorCommands } from "./commands.js";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";
import { LinkUpdates } from "./linkUpdates.js";
import { WorkspaceMaps } from "./workspaceMaps.js";

const NEW_MAP = {
  viewType: MAP_VIEW_TYPE,
  title: "New Wardley Map",
  saveLabel: "Create map",
  filters: { "Wardley Map": ["wmap", "owm"] },
  defaultFileName: "wardley-map.wmap",
};

export function activate(context: vscode.ExtensionContext): void {
  const maps = new WorkspaceMaps();
  const diagnostics = new WardleyDiagnostics(maps);
  const editors = new MapEditor(context, diagnostics).register();
  context.subscriptions.push(
    maps,
    diagnostics,
    editors,
    LinkUpdates.register(),
    ...new EditorCommands(editors).register(),
    registerNewDocumentCommand(vscode, "wardley.newMap", {
      ...NEW_MAP,
      text: wardleyNotation.newModelText("New map"),
    }),
    registerNewDocumentCommand(vscode, "wardley.newMapFromExample", {
      ...NEW_MAP,
      text: wardleyNotation.exampleText,
    }),
  );
}

export function deactivate(): void {
  /* nothing to do — all resources are tied to context.subscriptions */
}
