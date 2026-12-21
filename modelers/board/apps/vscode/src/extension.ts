import type * as vscode from "vscode";

import { BoardEditorRegistration } from "./boardEditor.js";

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(new BoardEditorRegistration(context).register());
}

export function deactivate(): void {
  // every resource is tied to context.subscriptions
}
