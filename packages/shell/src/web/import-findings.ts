import type { ProblemItem } from "../core/index.js";
import type { WebFinding } from "./types.js";

/**
 * One finding of an import, as the problems list and the console show it.
 */
export class ImportFinding {
  constructor(private readonly finding: WebFinding) {}

  /** "Line 12 · Order Placed -> Nowhere": the line, and what stands on it; else its own place. */
  #location(): string | undefined {
    const finding = this.finding;
    if (finding.line === undefined) return finding.location;
    const text = finding.text?.trim();
    return text ? `Line ${finding.line} · ${text}` : `Line ${finding.line}`;
  }

  /**
   * The finding as a row of the problems list (guide §5.10): the message, its line and text below
   * it, and the element a click on the row selects where the document still has it.
   */
  problemItem(hasElement: (elementId: string) => boolean): ProblemItem {
    const finding = this.finding;
    const location = this.#location();
    const elementId =
      finding.elementId !== undefined && hasElement(finding.elementId)
        ? finding.elementId
        : undefined;
    return {
      severity: finding.severity ?? "warning",
      message: finding.message,
      ...(location === undefined ? {} : { location }),
      ...(elementId === undefined ? {} : { elementId }),
    };
  }

  /** One console line, as the import reported it. */
  consoleLine(): string {
    const finding = this.finding;
    const line = finding.line === undefined ? "" : `Line ${finding.line}: `;
    const text = finding.text === undefined ? "" : ` (“${finding.text}”)`;
    return `${line}${finding.message}${text}`;
  }
}

/**
 * What the last import found, each finding until an edit removes the element it is about: one
 * whose element the import placed and the diagram no longer has goes, and an undo brings it back.
 */
export class ImportFindings {
  #findings: readonly WebFinding[] = [];
  #placedAtImport: ReadonlySet<string> = new Set();

  imported(findings: readonly WebFinding[], hasElement: (elementId: string) => boolean): void {
    this.#findings = findings;
    this.#placedAtImport = new Set(
      findings.flatMap(({ elementId }) =>
        elementId !== undefined && hasElement(elementId) ? [elementId] : [],
      ),
    );
  }

  remaining(hasElement: (elementId: string) => boolean): readonly WebFinding[] {
    return this.#findings.filter(
      ({ elementId }) =>
        elementId === undefined || !this.#placedAtImport.has(elementId) || hasElement(elementId),
    );
  }
}
