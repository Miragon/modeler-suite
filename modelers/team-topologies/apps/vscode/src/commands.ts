import * as vscode from "vscode";
import { EditorCommandTargets } from "@miragon/modeler-shell/vscode/extension";
import { DIAGRAM_VIEW_TYPE } from "./diagramEditorOptions.js";
import type { WebviewCommand } from "./protocol.js";

export const PNG_VIEW_TYPE = "teamTopologies.pngEditor";

/** The Command Palette commands that run the same handlers as the webview menu (guide §13.5). */
export const WEBVIEW_COMMANDS: Readonly<Record<WebviewCommand, string>> = {
  fitView: "teamTopologies.fitView",
  exportPng: "teamTopologies.exportPng",
  exportSvg: "teamTopologies.exportSvg",
};

/** Text and diagram side by side (guide §13.5), from the editor title of either editor. */
export const OPEN_SOURCE_COMMAND = "teamTopologies.openSource";
const OPEN_DIAGRAM_COMMAND = "teamTopologies.openDiagram";

export const NO_DIAGRAM_MESSAGE = "Open a Team Topologies diagram in the diagram editor first.";

/** What the commands act on: the open diagrams of both editors. */
interface CommandDiagrams {
  /** Runs the menu entry's handler of the focused diagram; false when none has the focus. */
  runCommand(name: WebviewCommand): boolean;
  /** The text diagram focused, or focused last, revealed. */
  revealTextDiagram(): Promise<vscode.Uri | undefined>;
}

/** The extension's commands beyond the shell's: the webview menu's, and text and diagram side by side. */
export class TopologyCommands {
  readonly #diagrams: CommandDiagrams;
  readonly #targets = new EditorCommandTargets(vscode);

  constructor(diagrams: CommandDiagrams) {
    this.#diagrams = diagrams;
  }

  register(): vscode.Disposable[] {
    return [...this.#registerWebview(), ...this.#registerSideBySide()];
  }

  #registerSideBySide(): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand(OPEN_SOURCE_COMMAND, async (argument?: unknown) => {
        const uri =
          this.#targets.resourceOf(argument) ?? (await this.#diagrams.revealTextDiagram());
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

  /** Forwards the name to the focused diagram, which runs its menu entry's handler. */
  #registerWebview(): vscode.Disposable[] {
    return (Object.keys(WEBVIEW_COMMANDS) as WebviewCommand[]).map((name) =>
      vscode.commands.registerCommand(WEBVIEW_COMMANDS[name], () => {
        if (!this.#diagrams.runCommand(name)) {
          void vscode.window.showInformationMessage(NO_DIAGRAM_MESSAGE);
        }
      }),
    );
  }
}
