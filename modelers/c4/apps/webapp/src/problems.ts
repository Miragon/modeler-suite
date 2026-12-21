import type { Diagnostic } from "@miragon/c4-schema-model";
import type { ProblemSeverity } from "@miragon/modeler-shell";
import type { ProblemSeverities, WebFinding } from "@miragon/modeler-shell/web";

/** A statement longer than this is cut in the row's place, so the row stays two lines. */
const SOURCE_LENGTH = 60;

/** The problems of one workspace text, from the parser's diagnostics. */
export class WorkspaceProblems {
  readonly #diagnostics: readonly Diagnostic[];
  readonly #text: string;

  constructor(diagnostics: readonly Diagnostic[], text: string) {
    this.#diagnostics = diagnostics;
    this.#text = text;
  }

  /** The first line of the statement a diagnostic names, trimmed and cut to the row's width. */
  static #sourceLine(lines: readonly string[], line: number): string | undefined {
    const source = lines[line - 1]?.trim();
    if (!source) return undefined;
    return source.length > SOURCE_LENGTH
      ? `${source.slice(0, SOURCE_LENGTH - 1).trimEnd()}…`
      : source;
  }

  /**
   * The parser's errors and warnings as rows of the problems list (guide §5.10), errors first and
   * each kind in the order of the text: the message, its line and statement, and the element a
   * click on the row reveals. Infos stay out: they describe what the modeler keeps for
   * Structurizr, not something to fix.
   */
  findings(): WebFinding[] {
    const problems = this.#diagnostics.flatMap((diagnostic) =>
      diagnostic.severity === "info" ? [] : [{ diagnostic, severity: diagnostic.severity }],
    );
    // Split once: the list is built again after every edit, and a large workspace has many rows.
    const lines = problems.length === 0 ? [] : this.#text.split(/\r\n|\r|\n/);
    return problems
      .sort((a, b) => RANK[a.severity] - RANK[b.severity] || a.diagnostic.line - b.diagnostic.line)
      .map(({ diagnostic, severity }) => ({
        severity,
        message: diagnostic.message,
        line: diagnostic.line,
        text: WorkspaceProblems.#sourceLine(lines, diagnostic.line),
        elementId: diagnostic.elementId,
      }));
  }

  static #counted(count: number, noun: string): string {
    return count === 1 ? `1 ${noun}` : `${count} ${noun}s`;
  }

  /** The toast after an opened workspace with problems points at the pill (guide §9). */
  static openedWithProblemsText(
    { errors, warnings }: ProblemSeverities,
    pillLabel: string,
  ): string {
    const found = [
      ...(errors > 0 ? [WorkspaceProblems.#counted(errors, "error")] : []),
      ...(warnings > 0 ? [WorkspaceProblems.#counted(warnings, "warning")] : []),
    ].join(" and ");
    return `Opened with ${found}. Details under “${pillLabel}” bottom left.`;
  }
}

const RANK: Readonly<Record<ProblemSeverity, number>> = { error: 0, warning: 1 };
