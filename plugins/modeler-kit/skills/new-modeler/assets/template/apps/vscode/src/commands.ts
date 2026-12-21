import * as vscode from 'vscode';
import { EditorCommandTargets } from '@miragon/modeler-shell/vscode/extension';
import { DIAGRAM_VIEW_TYPE } from './diagramEditorOptions.js';

/** New Empty and New … from Example (guide §13.5): commands, `file/newFile` and the walkthrough. */
export const NEW_DIAGRAM_COMMAND = '__NOTATION__.newDiagram';
export const NEW_DIAGRAM_FROM_EXAMPLE_COMMAND = '__NOTATION__.newDiagramFromExample';

/** Text and diagram side by side (guide §13.5), from the editor title of either editor. */
export const OPEN_SOURCE_COMMAND = '__NOTATION__.openSource';
export const OPEN_DIAGRAM_COMMAND = '__NOTATION__.openDiagram';

export const NO_DIAGRAM_MESSAGE = 'Open a diagram in the __DISPLAY_NAME__ editor first.';
export const NO_SOURCE_MESSAGE = 'Open a .__EXT__ file first.';

/** The diagram editors the commands drive. */
interface DiagramEditors {
  revealActiveDocument(): vscode.Uri | undefined;
}

/**
 * The extension's commands: text and diagram side by side.
 */
export class EditorCommands {
  readonly #editors: DiagramEditors;
  readonly #targets = new EditorCommandTargets(vscode);

  constructor(editors: DiagramEditors) {
    this.#editors = editors;
  }

  register(): vscode.Disposable[] {
    // The plumbing knows a diagram tab VS Code restored after a reload only once it is shown.
    const revealSourceDiagram = async () =>
      this.#editors.revealActiveDocument() ?? this.#targets.revealRestoredTab(DIAGRAM_VIEW_TYPE);
    return [
      vscode.commands.registerCommand(OPEN_SOURCE_COMMAND, async (argument?: unknown) => {
        const uri = this.#targets.resourceOf(argument) ?? (await revealSourceDiagram());
        if (!uri) return void vscode.window.showInformationMessage(NO_DIAGRAM_MESSAGE);
        return vscode.commands.executeCommand(
          'vscode.openWith',
          uri,
          'default',
          vscode.ViewColumn.Beside,
        );
      }),
      vscode.commands.registerCommand(OPEN_DIAGRAM_COMMAND, (argument?: unknown) => {
        const uri =
          this.#targets.resourceOf(argument) ?? vscode.window.activeTextEditor?.document.uri;
        if (!uri) return void vscode.window.showInformationMessage(NO_SOURCE_MESSAGE);
        return vscode.commands.executeCommand(
          'vscode.openWith',
          uri,
          DIAGRAM_VIEW_TYPE,
          vscode.ViewColumn.Beside,
        );
      }),
    ];
  }
}
