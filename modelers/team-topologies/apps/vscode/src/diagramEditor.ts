import * as vscode from "vscode";
import {
  registerModelerEditor,
  type ModelerEditor,
  type ModelerEditorRegistration,
} from "@miragon/modeler-shell/vscode/extension";
import type { TopologyDiagnosticsLike } from "./diagnostics.js";
import { DIAGRAM_EDITOR_OPTIONS } from "./diagramEditorOptions.js";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";
import { ImageExport } from "./exportImage.js";
import type { HostToWebview, WebviewToHost } from "./protocol.js";

/** The open text diagrams: the focused one, the one focused last, and their Command Palette commands. */
export type DiagramEditors = ModelerEditorRegistration<vscode.TextDocument>;

type DiagramEditor = ModelerEditor<vscode.TextDocument>;

export const INSERT_EXAMPLE_FAILED =
  "Couldn't insert the example: fix the problems of this file first.";

/**
 * VS Code gives a save participant about 1.5 s before it skips it, and drops one that overruns
 * repeatedly; a webview that doesn't answer in time is saved without its draft instead.
 */
export const FLUSH_TIMEOUT_MS = 1000;

/** The webview's answers to the flushes a save asks of it, one webview each. */
class WebviewFlushes {
  readonly #editor: DiagramEditor;
  readonly #pending = new Map<number, () => void>();
  #nextId = 1;

  constructor(editor: DiagramEditor) {
    this.#editor = editor;
  }

  /** Resolves once the webview committed its draft (or did not answer in time) and its edit landed. */
  request(): Promise<void> {
    return new Promise<void>((resolve) => {
      const id = this.#nextId++;
      const finish = (): void => {
        clearTimeout(timer);
        this.#pending.delete(id);
        resolve();
      };
      const timer = setTimeout(finish, FLUSH_TIMEOUT_MS);
      this.#pending.set(id, finish);
      this.#editor.post({ type: "flush", id } satisfies HostToWebview).then((delivered) => {
        if (!delivered) finish();
      }, finish);
    }).then(() => this.#editor.written());
  }

  answered(id: number): void {
    this.#pending.get(id)?.();
  }

  dispose(): void {
    for (const finish of [...this.#pending.values()]) finish();
  }
}

/**
 * The custom editor for `.tt`/`.ttm.json` on the shell's document plumbing; a save first commits a
 * field still being typed in.
 */
export class TopologyDiagramEditor {
  readonly #context: Pick<vscode.ExtensionContext, "extensionUri">;
  readonly #diagnostics: TopologyDiagnosticsLike;
  readonly #flushes = new WeakMap<DiagramEditor, WebviewFlushes>();

  constructor(
    context: Pick<vscode.ExtensionContext, "extensionUri">,
    diagnostics: TopologyDiagnosticsLike,
  ) {
    this.#context = context;
    this.#diagnostics = diagnostics;
  }

  register(): DiagramEditors {
    return registerModelerEditor<vscode.TextDocument, WebviewToHost>(vscode, this.#context, {
      ...DIAGRAM_EDITOR_OPTIONS,
      insertExample: (text) => {
        const withExample = teamTopologiesNotation.withExampleInserted(text);
        if (withExample !== text) return withExample;
        void vscode.window.showErrorMessage(INSERT_EXAMPLE_FAILED);
        return undefined;
      },
      diagnostics: this.#diagnostics,
      onDidOpen: (editor) => this.#watchSaves(editor),
      onMessage: (message, editor) => {
        switch (message.type) {
          case "flushed":
            return this.#flushes.get(editor)?.answered(message.id);
          case "export":
            return new ImageExport(editor.document.uri).save(message);
          default:
            return undefined;
        }
      },
    });
  }

  #watchSaves(editor: DiagramEditor): vscode.Disposable {
    const flush = new WebviewFlushes(editor);
    this.#flushes.set(editor, flush);
    // An inspector field commits on blur or Enter, and Ctrl/Cmd+S keeps the focus where it is. An
    // autosave after a delay is left alone: it would commit, and add an undo step, mid-typing.
    const willSave = vscode.workspace.onWillSaveTextDocument((event) => {
      if (event.document.uri.toString() !== editor.document.uri.toString()) return;
      if (event.reason === vscode.TextDocumentSaveReason.AfterDelay) return;
      event.waitUntil(flush.request());
    });
    return {
      dispose: () => {
        willSave.dispose();
        flush.dispose();
      },
    };
  }
}
