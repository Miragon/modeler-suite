import * as vscode from "vscode";
import { parseWorkspace, type ParseResult } from "@miragon/c4-dsl";
import { c4Notation } from "@miragon/c4-dsl/notation";
import {
  NotationDiagnostics,
  type NotationDocumentLike,
  type NotationFindingLike,
  type NotationInformationLike,
  type ProblemCounts,
} from "@miragon/modeler-shell/vscode/extension";

/** The source the Problems view names, and the name of the collection. */
export const DIAGNOSTIC_SOURCE = "C4 Modeler";

/** Read-only copies (Git diffs, history) would list every problem a second time. */
const IGNORED_SCHEMES: ReadonlySet<string> = new Set(["git", "gitlens", "vscode-scm"]);

/** The first token, after an optional `id =`, starts with `/*`: the line opens a block comment. */
const OPENS_BLOCK_COMMENT = /^(?:[^\s"]+\s+=\s+)?\/\*/;

/** The parse of the text read last: the information findings and Go to View read a text once. */
class LastParse {
  #text: string | undefined;
  #parse: ParseResult | undefined;

  of(text: string): ParseResult {
    if (this.#parse === undefined || this.#text !== text) {
      this.#parse = parseWorkspace(text);
      this.#text = text;
    }
    return this.#parse;
  }
}

/**
 * The Problems view's collection: the shell's diagnostics on the C4 notation (`c4.<code>`) for
 * every open Structurizr workspace, whatever language another extension gave it, and every C4
 * editor's document. It keeps each editor's last parse without a rejection, which the canvas of an
 * invalid file shows (guide §13.5), so Go to View lists its views.
 */
export class C4Diagnostics extends NotationDiagnostics<
  vscode.Uri,
  vscode.Range,
  vscode.Diagnostic
> {
  readonly #lastParse: LastParse;
  readonly #readableParses = new Map<string, ParseResult>();

  constructor() {
    const lastParse = new LastParse();
    super(vscode, { findings: C4Diagnostics.#c4Findings }, DIAGNOSTIC_SOURCE, {
      codePrefix: "c4.",
      informationFindings: (text) => C4Diagnostics.#informationFindings(lastParse, text),
      checkOpenDocuments: {
        workspace: vscode.workspace,
        isChecked: C4Diagnostics.isStructurizrWorkspaceDocument,
      },
    });
    this.#lastParse = lastParse;
  }

  override refresh(document: NotationDocumentLike<vscode.Uri>): ProblemCounts {
    const counts = super.refresh(document);
    const current = this.#parseOf(document.getText());
    if (current?.ok) this.#readableParses.set(document.uri.toString(), current);
    return counts;
  }

  override clear(document: NotationDocumentLike<vscode.Uri>): void {
    super.clear(document);
    this.#readableParses.delete(document.uri.toString());
  }

  /** The current parse when the canvas can read it, else the last one it could, else none. */
  readable(document: NotationDocumentLike<vscode.Uri>): ParseResult | undefined {
    const current = this.#parseOf(document.getText());
    if (current?.ok) return current;
    return this.#readableParses.get(document.uri.toString());
  }

  override dispose(): void {
    super.dispose();
    this.#readableParses.clear();
  }

  #parseOf(text: string): ParseResult | undefined {
    try {
      return this.#lastParse.of(text);
    } catch {
      return undefined;
    }
  }

  /**
   * Whether the text is a Structurizr workspace: after blank lines and comments its first statement
   * is `workspace` or a directive (`!const` may come before it). `.dsl` is also ACPI's source
   * extension (R-UX §5.4) and `.c4` LikeC4's, and those files must get no findings of this modeler.
   * Comments follow the reference parser, as the canvas's parser does: a line that starts with the
   * opening marker and ends with the closing one is a comment of its own, block comments nest, and a
   * `//` line never closes one.
   */
  static isStructurizrWorkspaceText(text: string): boolean {
    let commentDepth = 0;
    for (const physicalLine of text.split("\n")) {
      const line = physicalLine.trim();
      if (line === "" || line.startsWith("//") || line.startsWith("#")) continue;
      if (line.startsWith("/*") && line.endsWith("*/")) continue;
      if (OPENS_BLOCK_COMMENT.test(line)) {
        commentDepth += 1;
      } else if (commentDepth > 0) {
        if (line.endsWith("*/")) commentDepth -= 1;
      } else {
        return /^workspace(?:\s|$)/i.test(line) || /^![a-z]/i.test(line);
      }
    }
    return false;
  }

  /** The documents this modeler checks whatever their language id: a `.c4` or `.dsl` workspace. */
  static isStructurizrWorkspaceDocument(
    document: Pick<vscode.TextDocument, "uri" | "getText">,
  ): boolean {
    return (
      C4Diagnostics.#isCheckedFile(document.uri) &&
      C4Diagnostics.isStructurizrWorkspaceText(document.getText())
    );
  }

  static #isCheckedFile(uri: vscode.Uri): boolean {
    return !IGNORED_SCHEMES.has(uri.scheme) && /\.(?:c4|dsl)$/i.test(uri.path);
  }

  /**
   * The notation's errors and warnings. The editor refreshes the diagnostics while it opens: a
   * fault of the parser must not keep the diagram from opening, so it becomes a finding of its own.
   */
  static #c4Findings(text: string): readonly NotationFindingLike[] {
    try {
      return c4Notation.findings(text);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return [
        {
          code: "workspace-unreadable",
          severity: "error",
          line: 1,
          column: 1,
          endColumn: 1,
          message: `Couldn't check this file (${reason}). Report it with the file attached.`,
        },
      ];
    }
  }

  /**
   * An info describes what the modeler keeps for Structurizr, not something to fix: the Problems
   * view lists it, the pill leaves it out, as the web app's list does.
   */
  static #informationFindings(lastParse: LastParse, text: string): NotationInformationLike[] {
    try {
      return lastParse
        .of(text)
        .diagnostics.filter((diagnostic) => diagnostic.severity === "info")
        .map(({ code, line, column, endLine, endColumn, message }) => ({
          code,
          line,
          column,
          endLine,
          endColumn,
          message,
        }));
    } catch {
      return [];
    }
  }
}
