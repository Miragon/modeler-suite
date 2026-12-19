import { findNodeAtLocation, type Node } from "jsonc-parser";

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
  "id-duplicate",
  "id-reserved",
  "type-missing",
  "type-unknown",
  "property-unreadable",
  "position-unreadable",
  "position-outside-limits",
  "size-unreadable",
  "source-missing",
  "target-missing",
  "waypoints-unreadable",
  "group-nesting-outside-limits",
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

export type Path = readonly (string | number)[];

export interface Located {
  readonly offset: number;
  readonly length: number;
}

/** The text a finding is in, which counts its offsets in lines and characters. */
export class FindingText {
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
    let line = 0;
    let lineStart = 0;
    for (let index = this.text.indexOf("\n"); index !== -1 && index < offset;) {
      line += 1;
      lineStart = index + 1;
      index = this.text.indexOf("\n", lineStart);
    }
    return { line, character: offset - lineStart };
  }
}

/**
 * A value of the document, and where its parts are written. A level the file holds as JSON text
 * (egon.io 1.x wrote `dst` and `domain` that way) has no places of its own: every finding in it
 * points at that text.
 */
export class Place {
  private constructor(
    private readonly findings: DocumentProblem[],
    private readonly text: FindingText,
    private readonly locate: (path: Path) => Located,
  ) {}

  static root(findings: DocumentProblem[], text: string, root: Node): Place {
    return new Place(findings, new FindingText(text), (path) => Place.#locatedInTree(root, path));
  }

  /**
   * The document without a tree: a text that `JSON.parse` reads but a tree parser cannot descend
   * (a later duplicate key shadows a value nested thousands deep). Every finding points at the
   * first line, so only its spot is lost, never the finding.
   */
  static untraced(findings: DocumentProblem[], text: string): Place {
    const findingText = new FindingText(text);
    const firstLine = findingText.firstLine();
    return new Place(findings, findingText, () => firstLine);
  }

  child(...path: Path): Place {
    return new Place(this.findings, this.text, (rest) => this.locate([...path, ...rest]));
  }

  /** The value at `path` is JSON text; findings in what it holds point at the text. */
  embedded(...path: Path): Place {
    const located = this.locate(path);
    return new Place(this.findings, this.text, () => located);
  }

  error(code: DocumentProblemCode, message: string, path: Path = []): void {
    this.findings.push(this.text.problem(code, "error", message, this.locate(path)));
  }

  warning(code: DocumentProblemCode, message: string, path: Path = []): void {
    this.findings.push(this.text.problem(code, "warning", message, this.locate(path)));
  }

  /** A finding about the whole document, on its first line. */
  documentError(code: DocumentProblemCode, message: string): void {
    this.findings.push(this.text.problem(code, "error", message, this.text.firstLine()));
  }

  /**
   * The node at `path`, or at the deepest part of it the text has: a finding about a field that is
   * not there points at the object that lacks it. An object or array is marked by its key, so a
   * finding does not cover all of its lines.
   */
  static #locatedInTree(root: Node, path: Path): Located {
    let node: Node | undefined;
    for (let depth = path.length; node === undefined && depth > 0; depth -= 1) {
      node = findNodeAtLocation(root, path.slice(0, depth) as (string | number)[]);
    }
    const found = node ?? root;
    const key = found.parent?.type === "property" ? found.parent.children?.[0] : undefined;
    const marked = key && (found.type === "object" || found.type === "array") ? key : found;
    return { offset: marked.offset, length: marked.length };
  }
}

/** How a check reads the values of a document, as egon-core's import reads them. */
export abstract class JsonChecks {
  protected isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  /** Only `null` and `undefined` are absent, as egon-core reads a file: "", 0 and [] are there. */
  protected isPresent(value: unknown): boolean {
    return value !== undefined && value !== null;
  }

  protected hasOwn(value: unknown, key: string): boolean {
    return (
      typeof value === "object" &&
      value !== null &&
      Object.prototype.hasOwnProperty.call(value, key)
    );
  }

  protected isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
  }

  /** JSON text a level of an old file holds, read; `undefined` when it is no JSON. */
  protected decodedJson(text: string): { value: unknown } | undefined {
    try {
      return { value: JSON.parse(text) as unknown };
    } catch {
      return undefined;
    }
  }
}
