import * as vscode from "vscode";
import { EditorCommandTargets } from "@miragon/modeler-shell/vscode/extension";
import { MAP_VIEW_TYPE, type MapEditors } from "./mapEditor.js";
import { WEBVIEW_COMMANDS, type WebviewCommand } from "./protocol.js";

/** The command ids `registerEditorCommands` contributes (besides the webview actions). */
export const SHOW_SOURCE_COMMAND = "wardley.showSource";
export const SHOW_DIAGRAM_COMMAND = "wardley.showDiagram";

export const NO_DIAGRAM_MESSAGE = "Open a Wardley map in the diagram editor first.";

/** The commands of an open map: text/diagram toggle, fit and image export. */
export class EditorCommands {
  readonly #editors: MapEditors;
  readonly #targets = new EditorCommandTargets(vscode);

  constructor(editors: MapEditors) {
    this.#editors = editors;
  }

  /**
   * Shows the map Open Source to the Side means without a resource and returns its document: the
   * focused map, else the open map focused last (a link in the walkthrough takes the focus from the
   * map it means), else a map tab VS Code restored after a reload. Showing it focuses its group, so
   * the source opens beside the map, not beside the walkthrough.
   */
  async #revealSourceMap(): Promise<vscode.Uri | undefined> {
    return this.#editors.revealActiveDocument() ?? this.#targets.revealRestoredTab(MAP_VIEW_TYPE);
  }

  /** Commands for an open map: text/diagram toggle, fit and image export. */
  register(): vscode.Disposable[] {
    const editors = this.#editors;
    const showSource = vscode.commands.registerCommand(
      SHOW_SOURCE_COMMAND,
      async (argument?: unknown) => {
        const uri = this.#targets.resourceOf(argument) ?? (await this.#revealSourceMap());
        if (!uri) return void vscode.window.showInformationMessage(NO_DIAGRAM_MESSAGE);
        return vscode.commands.executeCommand(
          "vscode.openWith",
          uri,
          "default",
          vscode.ViewColumn.Beside,
        );
      },
    );

    const showDiagram = vscode.commands.registerCommand(
      SHOW_DIAGRAM_COMMAND,
      (argument?: unknown) => {
        const uri =
          this.#targets.resourceOf(argument) ?? vscode.window.activeTextEditor?.document.uri;
        if (!uri) return undefined;
        return vscode.commands.executeCommand(
          "vscode.openWith",
          uri,
          MAP_VIEW_TYPE,
          vscode.ViewColumn.Beside,
        );
      },
    );

    const diagramActions = (Object.keys(WEBVIEW_COMMANDS) as WebviewCommand[]).map((name) =>
      vscode.commands.registerCommand(WEBVIEW_COMMANDS[name], (argument?: unknown) => {
        if (!editors.runCommand(name, this.#targets.resourceOf(argument))) {
          void vscode.window.showInformationMessage(NO_DIAGRAM_MESSAGE);
        }
      }),
    );

    return [showSource, showDiagram, ...diagramActions];
  }
}
