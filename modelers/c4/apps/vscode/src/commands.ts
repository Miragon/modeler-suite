import * as vscode from "vscode";
import { EditorCommandTargets } from "@miragon/modeler-shell/vscode/extension";
import { diagramViewTypeFor } from "./diagramEditorOptions.js";
import type { WebviewCommand } from "./protocol.js";

/** New Empty and New … from Example (guide §13.5): commands, `file/newFile` and the walkthrough. */
export const NEW_DIAGRAM_COMMAND = "c4.newDiagram";
export const NEW_DIAGRAM_FROM_EXAMPLE_COMMAND = "c4.newDiagramFromExample";

/** Text and diagram side by side (guide §13.5), from the editor title of either editor. */
export const OPEN_SOURCE_COMMAND = "c4.openSource";
export const OPEN_DIAGRAM_COMMAND = "c4.openDiagram";

/** The views of the workspace in a QuickPick (SPEC 7.3). */
export const GO_TO_VIEW_COMMAND = "c4.goToView";

/** Opens every `workspace.dsl` in the C4 Modeler, written to the user settings on request only. */
export const USE_FOR_WORKSPACE_DSL_COMMAND = "c4.useForWorkspaceDsl";

/** The webview's own actions as commands; each posts its name to the focused diagram. */
export const WEBVIEW_COMMANDS: Readonly<Record<WebviewCommand, string>> = {
  fitView: "c4.fitView",
  exportPng: "c4.exportPng",
  exportSvg: "c4.exportSvg",
  parentView: "c4.parentView",
};

export const NO_DIAGRAM_MESSAGE = "Open a .c4 or .dsl file in the C4 Modeler first.";
export const NO_SOURCE_MESSAGE = "Open a .c4 or .dsl file first.";

/** What the commands act on: the diagrams the extension has open. */
export interface CommandDiagrams {
  /** The diagram focused last, else a diagram tab VS Code restored; its document. */
  revealDiagram(): Promise<vscode.Uri | undefined>;
  /** False when no diagram (or not the one of `uri`) is open to run the command. */
  runCommand(name: WebviewCommand, uri?: vscode.Uri): boolean;
}

/** The commands of the diagrams that are not the editors' own. */
export class C4Commands {
  readonly #diagrams: CommandDiagrams;
  readonly #targets = new EditorCommandTargets(vscode);

  constructor(diagrams: CommandDiagrams) {
    this.#diagrams = diagrams;
  }

  /** The webview's commands, then Open Source and Open Diagram. */
  register(): vscode.Disposable[] {
    return [...this.#registerWebviewCommands(), ...this.#registerSideBySideCommands()];
  }

  #registerSideBySideCommands(): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand(OPEN_SOURCE_COMMAND, async (argument?: unknown) => {
        const uri = this.#targets.resourceOf(argument) ?? (await this.#diagrams.revealDiagram());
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
        if (!uri) return void vscode.window.showInformationMessage(NO_SOURCE_MESSAGE);
        return vscode.commands.executeCommand(
          "vscode.openWith",
          uri,
          diagramViewTypeFor(uri.path),
          vscode.ViewColumn.Beside,
        );
      }),
    ];
  }

  /**
   * The Command Palette commands run the same handlers as the webview (guide §13.5): the command
   * only forwards its name to a diagram. A title button names its own diagram, whose group need not
   * be the focused one; the Command Palette means the focused diagram. `runCommand` returns false
   * when there is none (a keybinding of the user's own can still invoke the command then).
   */
  #registerWebviewCommands(): vscode.Disposable[] {
    return (Object.keys(WEBVIEW_COMMANDS) as WebviewCommand[]).map((name) =>
      vscode.commands.registerCommand(WEBVIEW_COMMANDS[name], (argument?: unknown) => {
        if (!this.#diagrams.runCommand(name, this.#targets.resourceOf(argument))) {
          void vscode.window.showInformationMessage(NO_DIAGRAM_MESSAGE);
        }
      }),
    );
  }
}
