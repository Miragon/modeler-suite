import * as vscode from "vscode";
import { EditorCommandTargets } from "@miragon/modeler-shell/vscode/extension";
import type { BoardEditors } from "./boardEditor.js";
import { BOARD_VIEW_TYPE } from "./boardEditorOptions.js";
import type { WebviewCommand } from "./protocol.js";

export const WEBVIEW_COMMANDS: Readonly<Record<WebviewCommand, string>> = {
  fitView: "eventStorming.fitView",
  exportPng: "eventStorming.exportPng",
  exportSvg: "eventStorming.exportSvg",
  exportPngTransparent: "eventStorming.exportPngTransparent",
  exportJson: "eventStorming.exportJson",
};

export const NO_BOARD_MESSAGE = "Open an Event Storming board in the board editor first.";

/** Text and board side by side (guide §13.5), from the editor title of either editor. */
export const OPEN_SOURCE_COMMAND = "eventStorming.openSource";
export const OPEN_BOARD_COMMAND = "eventStorming.openBoard";

/** The commands of an open board: text and board side by side, fit and the exports. */
export class BoardCommands {
  readonly #editors: BoardEditors;
  readonly #targets = new EditorCommandTargets(vscode);

  constructor(editors: BoardEditors) {
    this.#editors = editors;
  }

  /**
   * Shows the board Open Source to the Side means without a resource: the focused board, else the
   * one focused last (a walkthrough link took the focus), else a restored tab. Showing it focuses
   * its group.
   */
  async #revealSourceBoard(): Promise<vscode.Uri | undefined> {
    return this.#editors.revealActiveDocument() ?? this.#targets.revealRestoredTab(BOARD_VIEW_TYPE);
  }

  #registerSideBySideCommands(): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand(OPEN_SOURCE_COMMAND, async (argument?: unknown) => {
        const uri = this.#targets.resourceOf(argument) ?? (await this.#revealSourceBoard());
        if (!uri) return void vscode.window.showInformationMessage(NO_BOARD_MESSAGE);
        return vscode.commands.executeCommand(
          "vscode.openWith",
          uri,
          "default",
          vscode.ViewColumn.Beside,
        );
      }),
      vscode.commands.registerCommand(OPEN_BOARD_COMMAND, (argument?: unknown) => {
        const uri =
          this.#targets.resourceOf(argument) ?? vscode.window.activeTextEditor?.document.uri;
        if (!uri) return undefined;
        return vscode.commands.executeCommand(
          "vscode.openWith",
          uri,
          BOARD_VIEW_TYPE,
          vscode.ViewColumn.Beside,
        );
      }),
    ];
  }

  /**
   * The palette commands run the webview menu's handlers (guide §13.5) on the focused board only;
   * `runCommand` is false when none is focused.
   */
  #registerWebviewCommands(): vscode.Disposable[] {
    return (Object.keys(WEBVIEW_COMMANDS) as WebviewCommand[]).map((name) =>
      vscode.commands.registerCommand(WEBVIEW_COMMANDS[name], () => {
        if (!this.#editors.runCommand(name))
          void vscode.window.showInformationMessage(NO_BOARD_MESSAGE);
      }),
    );
  }

  /** The commands of an open board: text and board side by side, fit and the exports. */
  register(): vscode.Disposable[] {
    return [...this.#registerSideBySideCommands(), ...this.#registerWebviewCommands()];
  }
}
