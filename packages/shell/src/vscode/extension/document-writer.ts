import { minimalLineEdit } from "./text-lines.js";
import type { TextDocumentLike, VsCodeEditorLike } from "./types.js";

/** The parts of `vscode` a `DocumentWriter` needs. */
export type VsCodeDocumentEditLike = Pick<VsCodeEditorLike, "Range" | "WorkspaceEdit"> & {
  readonly workspace: Pick<VsCodeEditorLike["workspace"], "applyEdit">;
};

export interface DocumentWriteOptions {
  /**
   * Whether the change is the webview's own, which its canvas already shows: its change event is an
   * echo (`consumeEcho()`), not an update to import. "Insert example" passes `false`, so the canvas
   * imports the example and fits.
   */
  suppressEcho: boolean;
}

export interface DocumentWriter {
  /**
   * Queues `nextText(the document's text by then)`, written as one minimal `WorkspaceEdit`.
   * Resolves to `false` when VS Code refused the edit (a read-only file), `true` otherwise, also
   * when there was nothing to write (`undefined`, or the same text).
   */
  write(
    nextText: (currentText: string) => string | undefined,
    options: DocumentWriteOptions,
  ): Promise<boolean>;
  /** Whether the document's current text is the echo of an own write; true only once per write. */
  consumeEcho(): boolean;
  /** The writes queued or running. */
  readonly pending: number;
  /** Resolves once every write queued so far has landed or was refused. */
  settled(): Promise<void>;
}

/**
 * Writes texts into one document, each as one minimal `WorkspaceEdit`: every canvas change is one
 * undo step of the document's history (guide §13.5), and a side-by-side text editor keeps its
 * cursor. The writes run one at a time, each diffed against the document as the previous one left
 * it: a range computed before then would point at the wrong lines.
 */
export function createDocumentWriter(
  vscode: VsCodeDocumentEditLike,
  document: TextDocumentLike,
): DocumentWriter {
  const writer = new QueuedDocumentWriter(vscode, document);
  // A plain handle, as before the writer was a class: its functions work taken off the object.
  return {
    write: (nextText, options) => writer.write(nextText, options),
    consumeEcho: () => writer.consumeEcho(),
    get pending() {
      return writer.pending;
    },
    settled: () => writer.settled(),
  };
}

/**
 * The writer of one document: a queue of writes and the echoes they will cause.
 */
class QueuedDocumentWriter implements DocumentWriter {
  // A set: for edits A and B in quick succession every echo is recognised, in whatever order the
  // change events arrive.
  readonly #pendingEchoes = new Set<string>();
  #queue: Promise<unknown> = Promise.resolve();
  #pending = 0;

  constructor(
    private readonly vscode: VsCodeDocumentEditLike,
    private readonly document: TextDocumentLike,
  ) {}

  get pending(): number {
    return this.#pending;
  }

  write(
    nextText: (currentText: string) => string | undefined,
    { suppressEcho }: DocumentWriteOptions,
  ): Promise<boolean> {
    this.#pending++;
    const written = this.#queue
      .then(() => this.#apply(nextText(this.document.getText()), suppressEcho))
      .finally(() => this.#pending--);
    this.#queue = written.catch(() => undefined);
    return written;
  }

  consumeEcho(): boolean {
    return this.#pendingEchoes.delete(QueuedDocumentWriter.#echoKey(this.document.getText()));
  }

  settled(): Promise<void> {
    return this.#queue.then(() => undefined);
  }

  async #apply(text: string | undefined, suppressEcho: boolean): Promise<boolean> {
    if (text === undefined) return true;
    const change = minimalLineEdit(this.#lines(), text);
    if (!change) return true;
    // Registered before applyEdit, so the change event the edit causes is recognised as its echo.
    const key = QueuedDocumentWriter.#echoKey(text);
    if (suppressEcho) this.#pendingEchoes.add(key);
    const edit = new this.vscode.WorkspaceEdit();
    edit.replace(
      this.document.uri,
      new this.vscode.Range(
        change.start.line,
        change.start.character,
        change.end.line,
        change.end.character,
      ),
      change.text,
    );
    const applied = await Promise.resolve(this.vscode.workspace.applyEdit(edit)).then(
      (accepted) => accepted,
      () => false,
    );
    if (!applied && suppressEcho) this.#pendingEchoes.delete(key);
    return applied;
  }

  #lines(): string[] {
    const lines: string[] = [];
    for (let line = 0; line < this.document.lineCount; line++) {
      lines.push(this.document.lineAt(line).text);
    }
    return lines;
  }

  /** VS Code writes an inserted `\n` as the document's line break, so echoes compare without it. */
  static #echoKey(text: string): string {
    return text.replace(/\r\n/g, "\n");
  }
}
