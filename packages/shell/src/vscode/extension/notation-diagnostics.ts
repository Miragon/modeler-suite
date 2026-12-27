import type { ProblemCounts } from "../protocol.js";
import { splitLines } from "./text-lines.js";
import type { DisposableLike, RangeLike, UriLike } from "./types.js";

/**
 * A finding of a notation's parser, as `@miragon/modeler-api`'s `Finding` describes it: lines and
 * columns counted from 1, the end column exclusive.
 */
export interface NotationFindingLike {
  readonly code: string;
  readonly severity: "error" | "warning";
  readonly line: number;
  readonly message: string;
  readonly column?: number | undefined;
  readonly endLine?: number | undefined;
  readonly endColumn?: number | undefined;
}

/** A finding the Problems view lists as information: a finding without a severity. */
export type NotationInformationLike = Omit<NotationFindingLike, "severity">;

/** What the diagnostics read of a document: where it is and its text. */
export interface NotationDocumentLike<Uri extends UriLike = UriLike> {
  readonly uri: Uri;
  getText(): string;
}

/** What the diagnostics read of a notation: its descriptor's `findings`. */
export interface NotationFindingsLike {
  findings(text: string): readonly NotationFindingLike[];
}

/** `vscode.Diagnostic` as far as the diagnostics set it. */
export interface DiagnosticLike {
  source?: string;
  code?: string | number | { value: string | number; target: unknown };
}

/** `vscode.DiagnosticCollection` as far as the diagnostics use it. */
export interface DiagnosticCollectionLike<
  Uri extends UriLike,
  Diagnostic extends DiagnosticLike,
> extends DisposableLike {
  set(uri: Uri, diagnostics: readonly Diagnostic[]): void;
  delete(uri: Uri): void;
}

/** What the diagnostics need of `vscode`: a collection, a diagnostic and its range. */
export interface VsCodeDiagnosticsLike<
  Uri extends UriLike = UriLike,
  Range extends RangeLike = RangeLike,
  Diagnostic extends DiagnosticLike = DiagnosticLike,
> {
  readonly languages: {
    createDiagnosticCollection(name: string): DiagnosticCollectionLike<Uri, Diagnostic>;
  };
  readonly Diagnostic: new (range: Range, message: string, severity: number) => Diagnostic;
  readonly Range: new (
    startLine: number,
    startCharacter: number,
    endLine: number,
    endCharacter: number,
  ) => Range;
  readonly DiagnosticSeverity: {
    readonly Error: number;
    readonly Warning: number;
    /** Read for `informationFindings` only; VS Code's is 2. */
    readonly Information?: number;
  };
}

/** `vscode.DiagnosticSeverity.Information`. */
const INFORMATION_SEVERITY = 2;

/** How long typing in a document open as text pauses before its findings are read again. */
const TYPING_PAUSE_MS = 200;

/** `vscode.workspace` as far as the check of open text documents reads it. */
export interface OpenTextDocumentsLike<Uri extends UriLike = UriLike> {
  readonly textDocuments: readonly NotationDocumentLike<Uri>[];
  onDidOpenTextDocument(listener: (document: NotationDocumentLike<Uri>) => unknown): DisposableLike;
  onDidChangeTextDocument(
    listener: (event: { readonly document: NotationDocumentLike<Uri> }) => unknown,
  ): DisposableLike;
  onDidCloseTextDocument(
    listener: (document: NotationDocumentLike<Uri>) => unknown,
  ): DisposableLike;
}

/** The text documents whose findings the diagnostics keep while they are open, editor or not. */
export interface OpenDocumentsCheck<Uri extends UriLike = UriLike> {
  /** `vscode.workspace`. */
  readonly workspace: OpenTextDocumentsLike<Uri>;
  /** Whether an open text document is one of the notation's, by its name or its text. */
  isChecked(document: NotationDocumentLike<Uri>): boolean;
}

/** What the diagnostics add to the notation's findings; each part is optional. */
export interface NotationDiagnosticsOptions<Uri extends UriLike = UriLike> {
  /** Put before each finding's code in the Problems view (`c4.` gives `c4.name-duplicate`). */
  readonly codePrefix?: string | undefined;
  /**
   * What the Problems view lists as information besides the notation's findings, which are errors
   * and warnings: what a notation keeps for another tool rather than something to fix. The
   * problems pill leaves them out of its counts.
   */
  readonly informationFindings?: ((text: string) => readonly NotationInformationLike[]) | undefined;
  /**
   * Also keep the findings of every open text document `isChecked` accepts, from when it opens
   * until it closes, read again once typing pauses: the notation's files show their problems
   * without an editor of the modeler. A document an editor refreshed counts whatever it holds
   * until that editor closes.
   */
  readonly checkOpenDocuments?: OpenDocumentsCheck<Uri> | undefined;
  /**
   * Findings the host adds to the notation's for a document, which its text alone can't tell,
   * such as a link to a file the workspace does not hold. Default: none.
   */
  hostFindings?(document: NotationDocumentLike<Uri>): readonly NotationFindingLike[];
}

/**
 * The findings of a notation's parser in the Problems view and on the problems pill, one
 * collection named after the notation. A finding without a range marks its line from its first
 * character that is not white space; one with a range marks that range. Its code goes with it,
 * so a quick fix or a filter can switch on it. A document's entry lives while its editor is open
 * (and, with `checkOpenDocuments`, while it is open as a document of the notation). It is the
 * `diagnostics` of `registerModelerEditor`: `refresh` and `clear` are its editor's.
 * `options.hostFindings` adds the host's own findings after the notation's, in the same collection.
 */
export class NotationDiagnostics<
  Uri extends UriLike = UriLike,
  Range extends RangeLike = RangeLike,
  Diagnostic extends DiagnosticLike = DiagnosticLike,
> implements DisposableLike {
  readonly #collection: DiagnosticCollectionLike<Uri, Diagnostic>;
  /** The documents with an entry in the collection, by URI. */
  readonly #listed = new Set<string>();
  /** The documents an editor refreshed and did not clear yet, by URI. */
  readonly #inEditor = new Set<string>();
  readonly #typingPauses = new Map<string, ReturnType<typeof setTimeout>>();
  readonly #subscriptions: DisposableLike[] = [];

  constructor(
    private readonly vscode: VsCodeDiagnosticsLike<Uri, Range, Diagnostic>,
    private readonly notation: NotationFindingsLike,
    private readonly source: string,
    private readonly options: NotationDiagnosticsOptions<Uri> = {},
  ) {
    this.#collection = vscode.languages.createDiagnosticCollection(source);
    const openDocuments = options.checkOpenDocuments?.workspace;
    if (openDocuments === undefined) return;
    this.#subscriptions.push(
      openDocuments.onDidOpenTextDocument((document) => this.#checkOpen(document)),
      openDocuments.onDidChangeTextDocument(({ document }) =>
        this.#checkOnceTypingPauses(document),
      ),
      openDocuments.onDidCloseTextDocument((document) => this.#forget(document)),
    );
    for (const document of openDocuments.textDocuments) this.#checkOpen(document);
  }

  /** The editor of `document` opened or changed: its findings now, whatever it holds. */
  refresh(document: NotationDocumentLike<Uri>): ProblemCounts {
    if (this.options.checkOpenDocuments) this.#inEditor.add(document.uri.toString());
    return this.#check(document);
  }

  /** The editor of `document` closed: its findings go, unless it stays open as a checked one. */
  clear(document: NotationDocumentLike<Uri>): void {
    this.#inEditor.delete(document.uri.toString());
    if (this.options.checkOpenDocuments?.isChecked(document)) return;
    this.#forget(document);
  }

  dispose(): void {
    for (const pause of this.#typingPauses.values()) clearTimeout(pause);
    this.#typingPauses.clear();
    for (const subscription of this.#subscriptions.splice(0)) subscription.dispose();
    this.#collection.dispose();
  }

  #checkOpen(document: NotationDocumentLike<Uri>): void {
    const key = document.uri.toString();
    if (this.#inEditor.has(key) || this.options.checkOpenDocuments?.isChecked(document)) {
      this.#check(document);
    } else {
      this.#forget(document);
    }
  }

  /** An editor refreshes its document itself; no pause is awaited for a document never checked. */
  #checkOnceTypingPauses(document: NotationDocumentLike<Uri>): void {
    const key = document.uri.toString();
    if (this.#inEditor.has(key)) return;
    if (!this.#listed.has(key) && !this.options.checkOpenDocuments?.isChecked(document)) return;
    this.#cancelTypingPause(key);
    this.#typingPauses.set(
      key,
      setTimeout(() => {
        this.#typingPauses.delete(key);
        this.#checkOpen(document);
      }, TYPING_PAUSE_MS),
    );
  }

  #forget(document: NotationDocumentLike<Uri>): void {
    const key = document.uri.toString();
    this.#cancelTypingPause(key);
    if (this.#listed.delete(key)) this.#collection.delete(document.uri);
  }

  #cancelTypingPause(key: string): void {
    const pause = this.#typingPauses.get(key);
    if (pause === undefined) return;
    clearTimeout(pause);
    this.#typingPauses.delete(key);
  }

  #check(document: NotationDocumentLike<Uri>): ProblemCounts {
    const key = document.uri.toString();
    this.#cancelTypingPause(key);
    const text = document.getText();
    const lines = splitLines(text);
    const findings = [
      ...this.notation.findings(text),
      ...(this.options.hostFindings?.(document) ?? []),
    ];
    const information = this.options.informationFindings?.(text) ?? [];
    const informationSeverity = this.vscode.DiagnosticSeverity.Information ?? INFORMATION_SEVERITY;
    this.#collection.set(document.uri, [
      ...findings.map((finding) => this.#diagnostic(finding, lines, this.#severityOf(finding))),
      ...information.map((finding) => this.#diagnostic(finding, lines, informationSeverity)),
    ]);
    this.#listed.add(key);
    const errors = findings.filter((finding) => finding.severity === "error").length;
    return { count: findings.length, errors };
  }

  #severityOf(finding: NotationFindingLike): number {
    return finding.severity === "error"
      ? this.vscode.DiagnosticSeverity.Error
      : this.vscode.DiagnosticSeverity.Warning;
  }

  #diagnostic(
    finding: NotationInformationLike,
    lines: readonly string[],
    severity: number,
  ): Diagnostic {
    const lastLine = lines.length - 1;
    const lineIndex = Math.min(Math.max(finding.line - 1, 0), lastLine);
    const lineText = lines[lineIndex] ?? "";
    const range =
      finding.column === undefined
        ? new this.vscode.Range(
            lineIndex,
            lineText.length - lineText.trimStart().length,
            lineIndex,
            lineText.length,
          )
        : new this.vscode.Range(
            lineIndex,
            finding.column - 1,
            Math.min(Math.max((finding.endLine ?? finding.line) - 1, lineIndex), lastLine),
            (finding.endColumn ?? lineText.length + 1) - 1,
          );
    const diagnostic = new this.vscode.Diagnostic(range, finding.message, severity);
    diagnostic.source = this.source;
    diagnostic.code = `${this.options.codePrefix ?? ""}${finding.code}`;
    return diagnostic;
  }
}
