import * as vscode from "vscode";
import { EditorCommandTargets } from "@miragon/modeler-shell/vscode/extension";
import { DIAGRAM_VIEW_TYPE } from "./diagramEditorOptions.js";
import type { WebviewCommand } from "./protocol.js";

export const WEBVIEW_COMMANDS: Readonly<Record<WebviewCommand, string>> = {
  fitView: "businessModelCanvas.fitView",
  exportPng: "businessModelCanvas.exportPng",
  exportSvg: "businessModelCanvas.exportSvg",
};

export const NO_DIAGRAM_MESSAGE = "Open a Business Model Canvas in the canvas editor first.";

/** Text and diagram side by side (guide §13.5), from the editor title of either editor. */
export const OPEN_SOURCE_COMMAND = "businessModelCanvas.openSource";
export const OPEN_DIAGRAM_COMMAND = "businessModelCanvas.openDiagram";

/** The diagram editors the commands drive. */
interface DiagramEditors {
  runCommand(name: WebviewCommand, uri?: vscode.Uri): boolean;
  revealActiveDocument(): vscode.Uri | undefined;
}

/**
 * The extension's commands: text and canvas side by side, and the webview menu's commands.
 */
export class EditorCommands {
  readonly #editors: DiagramEditors;
  readonly #targets = new EditorCommandTargets(vscode);

  constructor(editors: DiagramEditors) {
    this.#editors = editors;
  }

  register(): vscode.Disposable[] {
    return [...this.#registerWebview(), ...this.#registerSideBySide()];
  }

  #registerSideBySide(): vscode.Disposable[] {
    const revealSourceDiagram = async () =>
      this.#editors.revealActiveDocument() ?? this.#targets.revealRestoredTab(DIAGRAM_VIEW_TYPE);
    return [
      vscode.commands.registerCommand(OPEN_SOURCE_COMMAND, async (argument?: unknown) => {
        const uri = this.#targets.resourceOf(argument) ?? (await revealSourceDiagram());
        if (!uri) return void vscode.window.showInformationMessage(NO_DIAGRAM_MESSAGE);
        return vscode.commands.executeCommand(
          "vscode.openWith",
          uri,
          "default",
          vscode.ViewColumn.Beside,
        );
      }),
      vscode.commands.registerCommand(OPEN_DIAGRAM_COMMAND, (argument?: unknown) => {
        const uri =
          this.#targets.resourceOf(argument) ?? vscode.window.activeTextEditor?.document.uri;
        if (!uri) return undefined;
        return vscode.commands.executeCommand(
          "vscode.openWith",
          uri,
          DIAGRAM_VIEW_TYPE,
          vscode.ViewColumn.Beside,
        );
      }),
    ];
  }

  /**
   * The Command Palette commands run the webview menu's handlers (guide §13.5). `runCommand`
   * returns false without a diagram, which a user's own keybinding can still reach.
   */
  #registerWebview(): vscode.Disposable[] {
    return (Object.keys(WEBVIEW_COMMANDS) as WebviewCommand[]).map((name) =>
      vscode.commands.registerCommand(WEBVIEW_COMMANDS[name], (argument?: unknown) => {
        if (!this.#editors.runCommand(name, this.#targets.resourceOf(argument))) {
          void vscode.window.showInformationMessage(NO_DIAGRAM_MESSAGE);
        }
      }),
    );
  }
}
