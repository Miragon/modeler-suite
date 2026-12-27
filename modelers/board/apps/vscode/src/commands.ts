import * as vscode from "vscode";
import {
  EditorCommandTargets,
  registerNewDocumentCommand,
  type ModelerEditorRegistration,
  type NewDocumentOptions,
  type VsCodeFilesLike,
} from "@miragon/modeler-shell/vscode/extension";

import { BOARD_VIEW_TYPE } from "./boardEditorOptions.js";
import { EXAMPLE } from "./example-files.js";
import { BoardExample } from "./example.js";

export const NEW_BOARD_COMMAND = "board.newBoard";
export const NEW_BOARD_FROM_EXAMPLE_COMMAND = "board.newBoardFromExample";
/** Text and board side by side (guide §13.5), from the editor title of the board. */
export const OPEN_SOURCE_COMMAND = "board.openSource";

export const NO_BOARD_MESSAGE = "Open a board in the board editor first.";

const NEW_BOARD = {
  viewType: BOARD_VIEW_TYPE,
  title: "New Board",
  saveLabel: "Create board",
  filters: { Board: ["board"] },
  defaultFileName: "untitled.board",
  // the board's editor claims *.board alone
  targetPath: (chosenPath: string) =>
    /\.board$/i.test(chosenPath) ? chosenPath : `${chosenPath}.board`,
  // an empty file is a new board: the board writes its header with the first change
  text: "",
} satisfies NewDocumentOptions;

/**
 * The board's commands, and the tab a restored window brings back.
 */
export class BoardCommands {
  readonly #targets = new EditorCommandTargets(vscode);

  /** `editors` is the board's registration: it knows which board had the focus last. */
  constructor(
    private readonly editors: Pick<
      ModelerEditorRegistration<vscode.TextDocument>,
      "revealActiveDocument"
    >,
  ) {}

  /**
   * The shell's "New … from Example" with one thing of the board's own: the example is a folder
   * of files, not one text. The shell's command still asks where the board goes, asks before it
   * replaces, says when it could not write and opens the board; its one write, of the file the
   * person picked, is the example written around that file, whatever text the shell hands it.
   */
  static #writingTheExample(): VsCodeFilesLike<vscode.Uri> {
    return {
      window: vscode.window,
      commands: vscode.commands,
      Uri: vscode.Uri,
      workspace: {
        get workspaceFolders() {
          return vscode.workspace.workspaceFolders;
        },
        fs: {
          stat: (uri) => vscode.workspace.fs.stat(uri),
          async writeFile(board) {
            const { kept } = await new BoardExample(EXAMPLE).write(vscode, board);
            const message = BoardExample.keptMessage(kept);
            if (message !== undefined) void vscode.window.showInformationMessage(message);
          },
        },
      },
    };
  }

  /** New Board, New Board from Example and Open Source to the Side. */
  register(): vscode.Disposable[] {
    const { editors } = this;
    return [
      registerNewDocumentCommand(vscode, NEW_BOARD_COMMAND, NEW_BOARD),
      registerNewDocumentCommand(
        BoardCommands.#writingTheExample(),
        NEW_BOARD_FROM_EXAMPLE_COMMAND,
        {
          ...NEW_BOARD,
          title: "New Board from Example",
          defaultFileName: "example.board",
        },
      ),
      vscode.commands.registerCommand(OPEN_SOURCE_COMMAND, async (argument?: unknown) => {
        const uri =
          this.#targets.resourceOf(argument) ??
          editors.revealActiveDocument() ??
          (await this.#targets.revealRestoredTab(BOARD_VIEW_TYPE));
        if (!uri) return void vscode.window.showInformationMessage(NO_BOARD_MESSAGE);
        return vscode.commands.executeCommand(
          "vscode.openWith",
          uri,
          "default",
          vscode.ViewColumn.Beside,
        );
      }),
    ];
  }
}
