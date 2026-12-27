import * as vscode from 'vscode';
import {
  IMAGE_EXPORT_KINDS,
  exportToFile,
  registerModelerEditor,
} from '@miragon/modeler-shell/vscode/extension';
import { EditorCommands } from './commands.js';
import { DiagramDiagnostics } from './diagnostics.js';
import { DIAGRAM_EDITOR_OPTIONS } from './diagramEditorOptions.js';
import type { WebviewToHost } from './protocol.js';

/**
 * The custom text editor on the shell's document plumbing: the document stays the source of
 * truth, so VS Code owns dirty state, saving, Git, diff and undo (guide §13.5). The shell writes the
 * webview HTML, connects the theme bridge, writes every canvas edit back as one minimal
 * WorkspaceEdit without importing its echo, answers "Insert example" and keeps the problems pill in
 * step; the modeler adds its diagnostics and its commands, and hands an export to the shell's save
 * dialog and notification.
 */
export class DiagramEditor {
  readonly #problems = new DiagramDiagnostics();

  register(context: Pick<vscode.ExtensionContext, 'extensionUri'>): vscode.Disposable {
    const problems = this.#problems;
    const editors = registerModelerEditor<vscode.TextDocument, WebviewToHost>(vscode, context, {
      ...DIAGRAM_EDITOR_OPTIONS,
      diagnostics: problems,
      onMessage: (message, editor) =>
        message.type === 'export'
          ? exportToFile(vscode, {
              kind: IMAGE_EXPORT_KINDS[message.format],
              data: message.data,
              sourceUri: editor.document.uri,
              defaultName: '__NOTATION__',
              fontFallback: message.fontFallback === true,
              platform: process.platform,
            })
          : undefined,
    });
    return vscode.Disposable.from(editors, problems, ...new EditorCommands(editors).register());
  }
}
