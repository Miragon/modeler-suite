import * as vscode from "vscode";
import {
  EditorCommandTargets,
  type EditorWebviewPanelLike,
} from "@miragon/modeler-shell/vscode/extension";
import { MAP_VIEW_TYPE } from "./mapEditorOptions.js";
import type { WebviewCommand } from "./protocol.js";

export const PNG_VIEW_TYPE = "contextMaps.pngEditor";

export const WEBVIEW_COMMANDS: Readonly<Record<WebviewCommand, string>> = {
  fitView: "contextMaps.fitView",
  exportPng: "contextMaps.exportPng",
  exportSvg: "contextMaps.exportSvg",
  exportJson: "contextMaps.exportJson",
  exportCml: "contextMaps.exportCml",
};

export const NO_MAP_MESSAGE = "Open a Context Maps diagram in the diagram editor first.";

/** Text and diagram side by side (guide §13.5), from the editor title of either editor. */
export const OPEN_SOURCE_COMMAND = "contextMaps.openSource";
const OPEN_DIAGRAM_COMMAND = "contextMaps.openDiagram";

/** The diagrams the commands act on: the focused one, or the text diagram focused last. */
type CommandDiagrams = Pick<ActivePanels, "revealTextDiagram" | "runCommand">;

/**
 * Registers the extension's commands: text and diagram side by side, and the webview menu's
 * commands in the Command Palette.
 */
export class ContextMapCommands {
  readonly #diagrams: CommandDiagrams;
  readonly #targets = new EditorCommandTargets(vscode);

  constructor(diagrams: CommandDiagrams) {
    this.#diagrams = diagrams;
  }

  /** The webview's commands, then Open Source and Open Diagram. */
  register(): vscode.Disposable[] {
    return [...this.#registerWebview(), ...this.#registerSideBySide()];
  }

  #registerSideBySide(): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand(OPEN_SOURCE_COMMAND, async (argument?: unknown) => {
        const uri =
          this.#targets.resourceOf(argument) ?? (await this.#diagrams.revealTextDiagram());
        if (!uri) return void vscode.window.showInformationMessage(NO_MAP_MESSAGE);
        return vscode.commands.executeCommand(
          "vscode.openWith",
          uri,
          "default",
          vscode.ViewColumn.Beside,
        );
      }),
      vscode.commands.registerCommand(OPEN_DIAGRAM_COMMAND, (argument?: unknown) => {
        const uri =
          this.#targets.resourceOf(argument) ?? vscode.window.activeTextEditor?.document.uri;
        if (!uri) return undefined;
        return vscode.commands.executeCommand(
          "vscode.openWith",
          uri,
          MAP_VIEW_TYPE,
          vscode.ViewColumn.Beside,
        );
      }),
    ];
  }

  /** The Command Palette forwards the webview menu's commands to the focused diagram (guide §13.5). */
  #registerWebview(): vscode.Disposable[] {
    return (Object.keys(WEBVIEW_COMMANDS) as WebviewCommand[]).map((name) =>
      vscode.commands.registerCommand(WEBVIEW_COMMANDS[name], () => {
        if (!this.#diagrams.runCommand(name))
          void vscode.window.showInformationMessage(NO_MAP_MESSAGE);
      }),
    );
  }
}

interface TrackedPanel {
  readonly panel: EditorWebviewPanelLike;
  readonly uri: vscode.Uri;
  /** A text document: it has a source to open beside the diagram. */
  readonly text: boolean;
}

/**
 * Tracks the diagram webviews of the text and the PNG editor: the focused one, so Command Palette
 * commands reach it, and the order they were focused in, so Open Source to the Side finds a diagram
 * after a walkthrough link took the focus.
 */
export class ActivePanels {
  private active: TrackedPanel | undefined;
  private readonly byFocus: TrackedPanel[] = [];
  readonly #targets = new EditorCommandTargets(vscode);

  /** Follows `panel` until it is disposed. */
  track(
    panel: EditorWebviewPanelLike,
    documentUri: vscode.Uri,
    { text }: { text: boolean },
  ): vscode.Disposable {
    const tracked: TrackedPanel = { panel, uri: documentUri, text };
    if (panel.active) {
      this.active = tracked;
      this.byFocus.unshift(tracked);
    } else {
      this.byFocus.push(tracked);
    }
    const viewState = panel.onDidChangeViewState(() => {
      if (panel.active) {
        this.active = tracked;
        this.bringToFront(tracked);
      } else if (this.active === tracked) {
        this.active = undefined;
      }
    });
    return new vscode.Disposable(() => {
      viewState.dispose();
      if (this.active === tracked) this.active = undefined;
      this.forget(tracked);
    });
  }

  private forget(tracked: TrackedPanel): void {
    const index = this.byFocus.indexOf(tracked);
    if (index !== -1) this.byFocus.splice(index, 1);
  }

  private bringToFront(tracked: TrackedPanel): void {
    this.forget(tracked);
    this.byFocus.unshift(tracked);
  }

  /**
   * The text diagram Open Source to the Side means: the focused one, else the one focused last (a
   * walkthrough link takes the focus), else a restored tab. Showing it focuses its group.
   */
  async revealTextDiagram(): Promise<vscode.Uri | undefined> {
    if (this.active) return this.active.text ? this.active.uri : undefined;
    const last = this.byFocus.find((tracked) => tracked.text);
    if (!last) return this.#targets.revealRestoredTab(MAP_VIEW_TYPE);
    last.panel.reveal(undefined, false);
    return last.uri;
  }

  /** False when no diagram is focused. */
  runCommand(name: WebviewCommand): boolean {
    if (!this.active) return false;
    void this.active.panel.webview.postMessage({ type: "command", name });
    return true;
  }
}
