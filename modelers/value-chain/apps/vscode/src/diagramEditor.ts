import * as vscode from "vscode";
import {
  IMAGE_EXPORT_KINDS,
  exportToFile,
  registerModelerEditor,
} from "@miragon/modeler-shell/vscode/extension";
import { DiagramCommands } from "./commands.js";
import { DiagramDiagnostics } from "./diagnostics.js";
import { DIAGRAM_EDITOR_OPTIONS } from "./diagramEditorOptions.js";
import type { WebviewToHost } from "./protocol.js";

export { DIAGRAM_VIEW_TYPE } from "./diagramEditorOptions.js";

export class DiagramEditor {
  constructor(private readonly context: Pick<vscode.ExtensionContext, "extensionUri">) {}

  /**
   * The custom editor for `*.vc` / `*.vc.json`: the JSON stays the document, so VS Code keeps dirty
   * state, saving, diff and undo, and each canvas change comes back as a minimal line edit.
   */
  register(): vscode.Disposable {
    const problems = new DiagramDiagnostics();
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
                // `chain.vc.json` and `chain.vc` suggest `chain.svg`.
                sourceExtension: /(\.vc)?\.[^./]+$/i,
                defaultName: "value-chain",
                fontFallback: message.fontFallback === true,
                platform: process.platform,
              })
            : undefined,
      },
    );
    return vscode.Disposable.from(editors, problems, ...new DiagramCommands(editors).register());
  }
}
