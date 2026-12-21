import type * as vscode from "vscode";

/** A file or folder VS Code renames or moves. */
export interface FileMove {
  readonly oldUri: vscode.Uri;
  readonly newUri: vscode.Uri;
}

/** Where files and folders are once VS Code has renamed or moved them. */
export class FileMoves {
  readonly #moves: readonly FileMove[];

  constructor(moves: readonly FileMove[]) {
    this.#moves = moves;
  }

  /** Where `uri` is once the moves are done; `undefined` when none of them takes it along. */
  locationOf(uri: vscode.Uri): vscode.Uri | undefined {
    const move = this.#moves.find(({ oldUri }) => FileMoves.isAtOrBelow(uri, oldUri));
    if (!move) return undefined;
    const rest = uri.path.slice(move.oldUri.path.replace(/\/$/, "").length);
    return move.newUri.with({ path: move.newUri.path.replace(/\/$/, "") + rest });
  }

  static isAtOrBelow(uri: vscode.Uri, folder: vscode.Uri): boolean {
    if (uri.scheme !== folder.scheme || uri.authority !== folder.authority) return false;
    const base = folder.path.endsWith("/") ? folder.path : `${folder.path}/`;
    return uri.path === folder.path || uri.path.startsWith(base);
  }
}
