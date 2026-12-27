import * as vscode from "vscode";
import {
  EditorCommandTargets,
  connectThemeBridge,
  currentAppearance,
  renderWebviewHtml,
} from "@miragon/modeler-shell/vscode/extension";
import type { DiagramEditors } from "./diagramEditor.js";
import { DIAGRAM_EDITOR_OPTIONS, DIAGRAM_VIEW_TYPE } from "./diagramEditorOptions.js";
import type { HostToWebview, WebviewCommand } from "./protocol.js";

/**
 * The diagram webviews of both editors, for the commands that name none: the text diagrams are the
 * shell's (`textDiagrams`), the PNG diagrams are rendered and followed here.
 */
export class DiagramPanels {
  private activePng: vscode.WebviewPanel | undefined;
  readonly #targets = new EditorCommandTargets(vscode);

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly textDiagrams: DiagramEditors,
  ) {}

  show(panel: vscode.WebviewPanel): void {
    const webview = panel.webview;
    const dist = vscode.Uri.joinPath(this.extensionUri, "dist");
    webview.options = { enableScripts: true, localResourceRoots: [dist] };
    const asset = (file: string): string =>
      webview.asWebviewUri(vscode.Uri.joinPath(dist, file)).toString();
    webview.html = renderWebviewHtml({
      cspSource: webview.cspSource,
      scriptUri: asset("webview.js"),
      styleUris: [asset("webview.css")],
      title: DIAGRAM_EDITOR_OPTIONS.title,
      lang: "en",
      appearance: currentAppearance(vscode, { themes: DIAGRAM_EDITOR_OPTIONS.themes }),
    });
    // Disposes itself with the panel; never kept in context.subscriptions.
    connectThemeBridge(vscode, panel, { themes: DIAGRAM_EDITOR_OPTIONS.themes });

    if (panel.active) this.activePng = panel;
    const viewState = panel.onDidChangeViewState(() => {
      if (panel.active) this.activePng = panel;
      else if (this.activePng === panel) this.activePng = undefined;
    });
    panel.onDidDispose(() => {
      viewState.dispose();
      if (this.activePng === panel) this.activePng = undefined;
    });
  }

  /** Never to a diagram focused earlier; false when none is focused. */
  runCommand(name: WebviewCommand): boolean {
    if (this.textDiagrams.runCommand(name)) return true;
    if (!this.activePng) return false;
    void this.activePng.webview.postMessage({ type: "command", name } satisfies HostToWebview);
    return true;
  }

  /**
   * The focused diagram, else the text diagram focused last (a walkthrough link takes the focus),
   * else a tab VS Code restored; showing it focuses its group, so the source opens beside it.
   */
  async revealTextDiagram(): Promise<vscode.Uri | undefined> {
    if (this.activePng) return undefined;
    return (
      this.textDiagrams.revealActiveDocument() ?? this.#targets.revealRestoredTab(DIAGRAM_VIEW_TYPE)
    );
  }
}
