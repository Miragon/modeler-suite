import * as vscode from "vscode";
import { parseWorkspace } from "@miragon/c4-dsl";
import {
  EditorCommandTargets,
  IMAGE_EXPORT_KINDS,
  exportToFile,
  registerModelerEditor,
  type ModelerEditor,
} from "@miragon/modeler-shell/vscode/extension";
import { C4Commands } from "./commands.js";
import type { C4Diagnostics } from "./diagnostics.js";
import {
  DIAGRAM_EDITOR_OPTIONS,
  DIAGRAM_VIEW_TYPES,
  insertedExample,
} from "./diagramEditorOptions.js";
import { GoToView } from "./goToView.js";
import { LikeC4 } from "./likeC4.js";
import type { WebviewToHost } from "./protocol.js";
import { webviewFlushes, type WebviewFlushes } from "./saveFlush.js";

type DiagramEditor = ModelerEditor<vscode.TextDocument>;

/*
 * The empty-file hint shows while the model has no element, also in a workspace that already
 * holds views or styles, which the example can't be merged into: the user asked, so the answer is
 * never silent (guide §9, §13.5).
 */
export const EXAMPLE_NEEDS_VALID_FILE =
  "Couldn't insert the example: fix the problems of this file first.";
export const EXAMPLE_NEEDS_EMPTY_FILE =
  "Couldn't insert the example: it only goes into a blank file or an empty workspace. Run New C4 Diagram from Example instead.";

/** The diagram editors of `.c4` and `.dsl` files, and the editors open in them. */
export class C4DiagramEditor {
  readonly #context: Pick<vscode.ExtensionContext, "extensionUri">;
  readonly #diagnostics: C4Diagnostics;
  /** The plumbing posts its own messages; Go to View posts to the editor of a document itself. */
  readonly #openEditors = new Map<string, DiagramEditor>();
  readonly #targets = new EditorCommandTargets(vscode);
  readonly #flushes = new WeakMap<DiagramEditor, WebviewFlushes>();
  /** The view type whose editor had the focus last, so a command means the diagram seen last. */
  #focusedLast: string | undefined;

  constructor(context: Pick<vscode.ExtensionContext, "extensionUri">, diagnostics: C4Diagnostics) {
    this.#context = context;
    this.#diagnostics = diagnostics;
  }

  static #insertExample(text: string): string | undefined {
    const withExample = insertedExample(text);
    if (withExample === undefined) {
      const message = parseWorkspace(text).ok ? EXAMPLE_NEEDS_EMPTY_FILE : EXAMPLE_NEEDS_VALID_FILE;
      void vscode.window.showErrorMessage(message);
    }
    return withExample;
  }

  /**
   * The inspector's "Defined on line N" (SPEC 5.6): the text editor of the document that is already
   * visible shows the line, else one opens beside the diagram. `line` counts from 1.
   */
  static async #revealSourceLine(document: vscode.TextDocument, line: unknown): Promise<void> {
    if (typeof line !== "number" || !Number.isInteger(line) || line < 1) return;
    const index = Math.min(line, document.lineCount) - 1;
    const range = new vscode.Range(index, 0, index, 0);
    const uri = document.uri.toString();
    const visible = vscode.window.visibleTextEditors.find(
      (editor) => editor.document.uri.toString() === uri,
    );
    const editor = await vscode.window.showTextDocument(document, {
      viewColumn: visible?.viewColumn ?? vscode.ViewColumn.Beside,
      selection: range,
    });
    editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
  }

  /**
   * The custom text editor on the shell's document plumbing: the document stays the source of
   * truth, so VS Code owns dirty state, saving, Git, diff and undo (guide §13.5). The shell writes the
   * webview HTML, connects the theme bridge, writes every canvas edit back as one minimal
   * WorkspaceEdit without importing its echo, answers "Insert example" and keeps the problems pill in
   * step; the modeler adds its diagnostics and its commands, hands an export to the shell's save
   * dialog and notification, and has a save commit a field still being typed in first. The editors of
   * `.c4` and of `.dsl` files are one editor with two view types, so the commands reach both.
   */
  register(): vscode.Disposable {
    const editors = new Map(
      DIAGRAM_VIEW_TYPES.map((viewType) => [viewType, this.#registerViewType(viewType)]),
    );
    const registrations = [...editors.values()];

    const revealActiveDocument = (): vscode.Uri | undefined => {
      const last = this.#focusedLast === undefined ? undefined : editors.get(this.#focusedLast);
      for (const registration of last ? [last, ...registrations] : registrations) {
        const uri = registration.revealActiveDocument();
        if (uri) return uri;
      }
      return undefined;
    };
    // The plumbing knows a diagram tab VS Code restored after a reload only once it is shown.
    const revealDiagram = async () =>
      revealActiveDocument() ?? this.#targets.revealRestoredTab(...DIAGRAM_VIEW_TYPES);
    return vscode.Disposable.from(
      ...registrations,
      ...new C4Commands({
        revealDiagram,
        runCommand: (name, uri) =>
          registrations.some((registration) => registration.runCommand(name, uri)),
      }).register(),
      new GoToView(
        async (uri) => {
          const target = uri ?? (await revealDiagram());
          return target && this.#openEditors.get(target.toString());
        },
        (document) => this.#diagnostics.readable(document),
      ).register(),
    );
  }

  #registerViewType(viewType: string) {
    return registerModelerEditor<vscode.TextDocument, WebviewToHost>(vscode, this.#context, {
      ...DIAGRAM_EDITOR_OPTIONS,
      viewType,
      insertExample: C4DiagramEditor.#insertExample,
      diagnostics: this.#diagnostics,
      onMessage: (message, editor) => {
        switch (message.type) {
          case "export":
            return exportToFile(vscode, {
              kind: IMAGE_EXPORT_KINDS[message.format],
              data: message.data,
              sourceUri: editor.document.uri,
              defaultName: "c4",
              fontFallback: message.fontFallback === true,
              platform: process.platform,
            });
          case "c4.flushed":
            return this.#flushes.get(editor)?.answered(message.id);
          case "c4.revealSource":
            return C4DiagramEditor.#revealSourceLine(editor.document, message.line);
          default:
            return undefined;
        }
      },
      onDidOpen: (editor) => this.#opened(editor, viewType),
    });
  }

  #opened(editor: DiagramEditor, viewType: string): vscode.Disposable | undefined {
    if (new LikeC4(LikeC4.isInstalled()).isModel(editor.document)) {
      // The plumbing hands on the panel VS Code resolved the editor with, which can close.
      const panel = editor.panel as unknown as vscode.WebviewPanel;
      void LikeC4.reopen({ document: editor.document, panel });
      return undefined;
    }
    const key = editor.document.uri.toString();
    this.#openEditors.set(key, editor);
    const flush = webviewFlushes(editor);
    this.#flushes.set(editor, flush);
    const noteFocus = (): void => {
      if (editor.panel.active) this.#focusedLast = viewType;
    };
    noteFocus();
    const viewState = editor.panel.onDidChangeViewState(noteFocus);
    // An inspector field or the label editor commits on blur or Enter, and Ctrl/Cmd+S keeps the
    // focus where it is. An autosave after a delay is left alone: it would commit, and add an
    // undo step, mid-typing.
    const willSave = vscode.workspace.onWillSaveTextDocument((event) => {
      if (event.document.uri.toString() !== key) return;
      if (event.reason === vscode.TextDocumentSaveReason.AfterDelay) return;
      event.waitUntil(flush.request());
    });
    return {
      dispose: () => {
        viewState.dispose();
        willSave.dispose();
        flush.dispose();
        if (this.#openEditors.get(key) === editor) this.#openEditors.delete(key);
      },
    };
  }
}
