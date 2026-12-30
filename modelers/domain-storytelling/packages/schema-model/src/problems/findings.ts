/**
 * The codes of the findings, `<subject>-<problem>` in the suite's vocabulary
 * (CONTRIBUTING.md#finding-codes). A host switches on the code; the message may change.
 */
export const DOCUMENT_PROBLEM_CODES = [
  "json-unreadable",
  "document-unreadable",
  "value-nesting-outside-limits",
  "story-missing",
  "story-unreadable",
  "elements-missing",
  "version-unreadable",
  "version-unknown",
  "title-unreadable",
  "description-unreadable",
  "scope-unreadable",
  "icon-set-unreadable",
  "element-unreadable",
  "id-missing",
  "id-empty",
  "id-unreadable",
  "id-duplicate",
  "id-reserved",
  "type-missing",
  "type-empty",
  "type-unknown",
  "property-unreadable",
  "position-unreadable",
  "position-outside-limits",
  "size-unreadable",
  "source-missing",
  "source-empty",
  "source-unreadable",
  "target-missing",
  "target-empty",
  "target-unreadable",
  "waypoints-unreadable",
  "group-nesting-outside-limits",
  "connection-end-not-found",
  "sequence-number-outside-limits",
  "group-not-found",
  "group-nesting-not-allowed",
  "value-ignored",
] as const;

export type DocumentProblemCode = (typeof DOCUMENT_PROBLEM_CODES)[number];

/** A place in the text, both zero-based, the character counted in UTF-16 code units as editors do. */
export interface DocumentPosition {
  readonly line: number;
  readonly character: number;
}

/** A finding of `documentProblems`, at the spot of the text it refers to. */
export interface DocumentProblem {
  readonly code: DocumentProblemCode;
  /** `error`: the editor does not open the text. `warning`: it opens, but may not keep everything. */
  readonly severity: "error" | "warning";
  readonly message: string;
  readonly offset: number;
  readonly length: number;
  readonly start: DocumentPosition;
  readonly end: DocumentPosition;
}

export interface Located {
  readonly offset: number;
  readonly length: number;
}

/** The text a finding is in, which counts its offsets in lines and characters. */
export class FindingText {
  /** Where each line starts, found once: a damaged file may have thousands of findings. */
  #lineStarts: readonly number[] | undefined;

  constructor(private readonly text: string) {}

  problem(
    code: DocumentProblemCode,
    severity: DocumentProblem["severity"],
    message: string,
    { offset, length }: Located,
  ): DocumentProblem {
    return {
      code,
      severity,
      message,
      offset,
      length,
      start: this.#positionAt(offset),
      end: this.#positionAt(offset + length),
    };
  }

  /** The first line, where a finding about the whole text points. */
  firstLine(): Located {
    const end = this.text.indexOf("\n");
    return { offset: 0, length: end === -1 ? this.text.length : end };
  }

  /**
   * The first `{` or `[` of the text that opens deeper than `limit` levels, the text itself being
   * level 1; brackets inside strings do not count. Read in one pass, without recursion, as the
   * text may nest far deeper than a call stack holds.
   */
  bracketDeeperThan(limit: number): Located | undefined {
    let depth = 0;
    let inString = false;
    for (let offset = 0; offset < this.text.length; offset += 1) {
      const character = this.text[offset];
      if (inString) {
        if (character === "\\") offset += 1;
        else if (character === '"') inString = false;
      } else if (character === '"') {
        inString = true;
      } else if (character === "{" || character === "[") {
        depth += 1;
        if (depth > limit) return { offset, length: 1 };
      } else if (character === "}" || character === "]") {
        depth -= 1;
      }
    }
    return undefined;
  }

  #positionAt(offset: number): DocumentPosition {
    const lineStarts = (this.#lineStarts ??= this.#findLineStarts());
    let line = 0;
    let end = lineStarts.length;
    while (end - line > 1) {
      const middle = (line + end) >> 1;
      if (lineStarts[middle]! <= offset) line = middle;
      else end = middle;
    }
    return { line, character: offset - lineStarts[line]! };
  }

  #findLineStarts(): number[] {
    const starts = [0];
    for (let index = this.text.indexOf("\n"); index !== -1;) {
      starts.push(index + 1);
      index = this.text.indexOf("\n", index + 1);
    }
    return starts;
  }
}
