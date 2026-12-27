import * as vscode from "vscode";
import {
  IMAGE_EXPORT_KINDS,
  exportToFile,
  registerModelerEditor,
} from "@miragon/modeler-shell/vscode/extension";
import { EditorCommands } from "./commands.js";
import { CanvasDiagnostics } from "./diagnostics.js";
import { DIAGRAM_EDITOR_OPTIONS } from "./diagramEditorOptions.js";
import type { WebviewToHost } from "./protocol.js";

export { DIAGRAM_VIEW_TYPE } from "./diagramEditorOptions.js";

export class DiagramEditor {
  constructor(private readonly context: Pick<vscode.ExtensionContext, "extensionUri">) {}

  /**
   * The custom editor for `*.bmc`. The text stays the document, so VS Code keeps dirty state,
   * saving, Git, diff and undo, and a canvas change comes back as a minimal line edit.
   */
  register(): vscode.Disposable {
    const problems = new CanvasDiagnostics();
    const editors = registerModelerEditor<vscode.TextDocument, WebviewToHost>(
      vscode,
      this.context,
      {
        ...DIAGRAM_EDITOR_OPTIONS,
        diagnostics: problems,
        onMessage: (message, editor) =>
          message.type === "export"
            ? exportToFile(vscode, {
                kind: IMAGE_EXPORT_KINDS[message.format],
                data: message.data,
                sourceUri: editor.document.uri,
                // `shop.bmc` suggests `shop.svg`.
                sourceExtension: /\.bmc$/i,
                defaultName: "canvas",
                fontFallback: message.fontFallback === true,
                platform: process.platform,
              })
            : undefined,
      },
    );
    return vscode.Disposable.from(editors, problems, ...new EditorCommands(editors).register());
  }
}
