import * as vscode from "vscode";
import type { ProblemCounts } from "@miragon/modeler-shell/vscode/extension";

import { boardProblem } from "./problems.js";

/** the owner of the board's entries in the Problems view, and their source */
export const BOARD_DIAGNOSTICS = "board";

/** Read-only copies (a Git diff, a file's history) would list every problem a second time. */
const IGNORED_SCHEMES: ReadonlySet<string> = new Set(["git", "gitlens", "vscode-scm"]);

/**
 * The problems of the board files VS Code has open.
 */
export class BoardFileDiagnostics implements BoardDiagnostics {
  readonly #collection = vscode.languages.createDiagnosticCollection(BOARD_DIAGNOSTICS);
  readonly #subscriptions: vscode.Disposable[];

  /** a file the board's editor opens by its name, whichever editor shows it right now */
  static #isBoardFile(document: vscode.TextDocument): boolean {
    return document.uri.path.toLowerCase().endsWith(".board");
  }

  /**
   * Keeps the Problems view in step with the board documents VS Code has open: one entry for a
   * text the board's reader refuses, with the reader's reason at the line it names, gone when the
   * text is valid again and when VS Code closes the document. A board file is checked when it is
   * opened and after every change of its text, in the board's editor or in a text editor alone;
   * a file of another name once the board's editor showed it, for as long as it has its entry.
   */
  constructor() {
    const collection = this.#collection;
    this.#subscriptions = [
      vscode.workspace.onDidOpenTextDocument((document) => {
        if (BoardFileDiagnostics.#isBoardFile(document)) this.refresh(document);
      }),
      vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
        // a save or a change of the dirty state: the text is the one that was checked
        if (contentChanges.length === 0) return;
        if (BoardFileDiagnostics.#isBoardFile(document) || collection.has(document.uri))
          this.refresh(document);
      }),
      vscode.workspace.onDidCloseTextDocument((document) => collection.delete(document.uri)),
    ];
    for (const document of vscode.workspace.textDocuments) {
      if (BoardFileDiagnostics.#isBoardFile(document)) this.refresh(document);
    }
  }

  refresh(document: vscode.TextDocument): ProblemCounts {
    const collection = this.#collection;
    const problem = IGNORED_SCHEMES.has(document.uri.scheme)
      ? undefined
      : boardProblem(document.getText());
    if (!problem) {
      collection.delete(document.uri);
      return { count: 0, errors: 0 };
    }
    const diagnostic = new vscode.Diagnostic(
      new vscode.Range(problem.line, 0, problem.line, problem.length),
      problem.message,
      vscode.DiagnosticSeverity.Error,
    );
    diagnostic.source = BOARD_DIAGNOSTICS;
    collection.set(document.uri, [diagnostic]);
    return { count: 1, errors: 1 };
  }

  dispose(): void {
    for (const subscription of this.#subscriptions.splice(0)) subscription.dispose();
    this.#collection.dispose();
  }
}

interface BoardDiagnostics extends vscode.Disposable {
  /**
   * Checks the document now and answers the counts for the shell's problems pill. The board's
   * editor calls it for the document it shows, whatever the file is called.
   */
  refresh(document: vscode.TextDocument): ProblemCounts;
}
