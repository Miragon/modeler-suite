import * as vscode from "vscode";
import {
  IMAGE_EXPORT_KINDS,
  exportToFile,
  registerModelerEditor,
} from "@miragon/modeler-shell/vscode/extension";
import { DiagramCommands } from "./commands.js";
import { StoryDiagnostics } from "./diagnostics.js";
import { DIAGRAM_EDITOR_OPTIONS } from "./diagramEditorOptions.js";
import type { WebviewToHost } from "./protocol.js";

export { DIAGRAM_VIEW_TYPE } from "./diagramEditorOptions.js";

export class DiagramEditor {
  constructor(private readonly context: Pick<vscode.ExtensionContext, "extensionUri">) {}

  /**
   * The custom editor for `*.egn` on the shell's document plumbing, with its Problems view entries
   * and its commands. The EGN text stays the document, so VS Code keeps dirty state, saving, Git,
   * diff and undo, and every change on the canvas comes back as a minimal line edit, so a text
   * editor beside the story keeps its cursor.
   */
  register(): vscode.Disposable {
    const problems = new StoryDiagnostics();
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
                sourceExtension: /\.[^./]+$/i,
                defaultName: "domain-story",
                fontFallback: message.fontFallback === true,
                platform: process.platform,
              })
            : undefined,
      },
    );
    return vscode.Disposable.from(editors, problems, ...new DiagramCommands(editors).register());
  }
}
