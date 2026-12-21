import * as vscode from "vscode";
import { registerModelerEditor } from "@miragon/modeler-shell/vscode/extension";
import { PICTURE_SUFFIXES } from "@miragon/board-files";

import { boardEditorOptions, MODEL_SUFFIXES } from "./boardEditorOptions.js";
import { BoardCommands } from "./commands.js";
import { BoardFileDiagnostics } from "./diagnostics.js";
import { VsCodeFilesBackend } from "./files/backend.js";
import { FileIndexes } from "./files/file-index.js";
import { DocumentWrites } from "./files/written.js";
import { ModelSaving } from "./saveModels.js";

/** The section of `miragon.board.saveModelsWithBoard`. */
export const BOARD_SETTINGS = "miragon.board";
export const SAVE_MODELS_SETTING = "saveModelsWithBoard";

/**
 * The board editor as VS Code registers it, with the settings it reads.
 */
export class BoardEditorRegistration {
  constructor(private readonly context: Pick<vscode.ExtensionContext, "extensionUri">) {}

  /** the setting as it is for the board file right now; off unless somebody turned it on */
  static #savesModels(board: vscode.Uri): boolean {
    return (
      vscode.workspace.getConfiguration(BOARD_SETTINGS, board).get(SAVE_MODELS_SETTING) === true
    );
  }

  /**
   * The custom editor for `*.board` on the shell's document plumbing, with its Problems view
   * entry and its commands. The board file is VS Code's text document, so dirty state, saving,
   * Git, diff and undo are VS Code's, and every change on the canvas comes back as a minimal line
   * edit. The models and pictures a board shows are the files of its repository, served to the
   * editor's webview through VS Code's own text documents and file system.
   */
  register(): vscode.Disposable {
    const { context } = this;
    const suffixes = { models: MODEL_SUFFIXES, pictures: PICTURE_SUFFIXES };
    // One index of a repository's files, however many of its boards are open.
    const indexes = FileIndexes.pool<vscode.Uri>(vscode, suffixes);
    const problems = new BoardFileDiagnostics();
    // Which documents the boards' pages wrote, kept here and not by an editor: VS Code builds a
    // new editor for a board that is opened again or renamed, and its models are still its own.
    const written = new DocumentWrites<vscode.Uri>(vscode).create();
    // the saves this extension makes itself, of whichever board: none of them is a person's
    const saving = new Set<string>();
    const fileThere = (document: { uri: unknown }): PromiseLike<boolean> =>
      vscode.workspace.fs.stat(document.uri as vscode.Uri).then(
        () => true,
        () => false,
      );
    const editors = registerModelerEditor<vscode.TextDocument>(vscode, context, {
      ...boardEditorOptions<vscode.TextDocument>((board) => {
        const backend = new VsCodeFilesBackend<vscode.Uri>(vscode, {
          board,
          suffixes,
          indexes,
          written,
        });
        const saver = new ModelSaving<vscode.Uri>(vscode, {
          board,
          enabled: () => BoardEditorRegistration.#savesModels(board),
          unsaved: backend.unsaved,
          saving,
          fileThere,
        }).listen();
        return {
          ...backend,
          dispose() {
            saver.dispose();
            backend.dispose();
          },
        };
      }),
      // No `clear`: the entry of a board that is still open as a text stays, and goes when VS
      // Code closes the document.
      diagnostics: { refresh: (document) => problems.refresh(document) },
    });
    return vscode.Disposable.from(
      editors,
      indexes,
      problems,
      written,
      ...new BoardCommands(editors).register(),
    );
  }
}
