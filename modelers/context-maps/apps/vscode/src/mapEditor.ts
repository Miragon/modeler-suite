import * as vscode from "vscode";
import {
  registerModelerEditor,
  type ModelerEditorRegistration,
} from "@miragon/modeler-shell/vscode/extension";
import type { ActivePanels } from "./commands.js";
import type { MapDiagnostics } from "./diagnostics.js";
import { MapExporter } from "./exportImage.js";
import { MAP_EDITOR_OPTIONS } from "./mapEditorOptions.js";
import type { WebviewToHost } from "./protocol.js";

/**
 * The custom editor for a map's text.
 */
export class MapEditor {
  constructor(
    private readonly panels: ActivePanels,
    private readonly diagnostics: MapDiagnostics,
  ) {}

  /**
   * The custom editor for `.cm`/`.cm.json`, on the shell's document plumbing: the JSON stays the
   * document, so VS Code keeps dirty state, saving, Git, diff and undo, and every change on the
   * canvas comes back as a minimal line edit. Its panels report to `panels`, which the `.cm.png`
   * editor shares, so a command reaches the focused diagram of either editor.
   */
  register(
    context: Pick<vscode.ExtensionContext, "extensionUri">,
  ): ModelerEditorRegistration<vscode.TextDocument> {
    const { panels, diagnostics } = this;
    return registerModelerEditor<vscode.TextDocument, WebviewToHost>(vscode, context, {
      ...MAP_EDITOR_OPTIONS,
      diagnostics: {
        refresh: (document) => diagnostics.refresh(document),
        clear: (document) => diagnostics.clear(document),
      },
      onDidOpen: (editor) => panels.track(editor.panel, editor.document.uri, { text: true }),
      onMessage: (message, editor) =>
        message.type === "export"
          ? new MapExporter(editor.document.uri).toFile(message)
          : undefined,
    });
  }
}
