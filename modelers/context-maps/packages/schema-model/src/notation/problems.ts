import {
  createScanner,
  findNodeAtLocation,
  parseTree,
  printParseErrorCode,
  type Node,
  type ParseError,
} from "jsonc-parser";
import { ContextMap, type SemanticFinding } from "../context-map.js";
import { parseDocumentText, type ParseIssue } from "../schema.js";

/** A problem of a map text, at character offsets of that text. */
export interface MapProblem {
  readonly severity: "error" | "warning";
  readonly message: string;
  /** A parse issue's code, or the rule of a semantic finding. */
  readonly code: string;
  readonly start: number;
  readonly end: number;
}

interface Span {
  readonly start: number;
  readonly end: number;
}

/** jsonc-parser recurses per level and overflows the stack a few thousand levels down. */
const TREE_PARSER_NESTING_LIMIT = 1_000;

const BYTE_ORDER_MARK = "\uFEFF";

interface Token {
  readonly first: string;
  readonly start: number;
  readonly end: number;
  readonly value: string;
}

class OpenContainer {
  #member: string | number = 0;
  #memberStart: number;

  /**
   * @param start Where the container starts: at its key when it is the value of a member.
   * @param named The indices of the paths that name this container.
   */
  constructor(
    readonly isArray: boolean,
    readonly start: number,
    readonly named: readonly number[],
    memberStart: number,
  ) {
    this.#memberStart = memberStart;
  }

  get member(): string | number {
    return this.#member;
  }

  /** Where that member starts: at its key in an object, at its value in an array. */
  get memberStart(): number {
    return this.#memberStart;
  }

  readMember(key: string, start: number): void {
    this.#member = key;
    this.#memberStart = start;
  }

  readElement(first: boolean, start: number): void {
    this.#member = first ? 0 : Number(this.#member) + 1;
    this.#memberStart = start;
  }
}

/**
 * The problems of a map text, each at the character offsets of the value it is about.
 */
export class MapProblems {
  readonly #text: string;

  constructor(text: string) {
    this.#text = text;
  }

  static #words(code: string): string {
    return code.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  }

  #span(node: Node | undefined): Span {
    const text = this.#text;
    if (!node) return { start: 0, end: Math.max(0, text.indexOf("\n")) || text.length };
    const target = node.parent?.type === "property" ? node.parent : node;
    return { start: target.offset, end: target.offset + target.length };
  }

  *#tokens(): Generator<Token> {
    const text = this.#text;
    const scanner = createScanner(text, true);
    scanner.setPosition(text.startsWith(BYTE_ORDER_MARK) ? 1 : 0);
    for (scanner.scan(); scanner.getTokenOffset() < text.length; scanner.scan()) {
      const start = scanner.getTokenOffset();
      const end = start + scanner.getTokenLength();
      yield { first: text.charAt(start), start, end, value: scanner.getTokenValue() };
    }
  }

  /**
   * Read as jsonc-parser reads it, and a bracket closes only a level of its own kind, as the tree
   * parser keeps nesting past any other: the depth found is never below the tree parser's.
   */
  #offsetBeyondNesting(limit: number): number | undefined {
    const closingBrackets: string[] = [];
    for (const { first, start } of this.#tokens()) {
      if (first === "{" || first === "[") {
        closingBrackets.push(first === "{" ? "}" : "]");
        if (closingBrackets.length > limit) return start;
      } else if (first === closingBrackets.at(-1)) {
        closingBrackets.pop();
      }
    }
    return undefined;
  }

  #syntaxTree(): { tree: Node | undefined; errors: ParseError[] } {
    const errors: ParseError[] = [];
    if (this.#offsetBeyondNesting(TREE_PARSER_NESTING_LIMIT) !== undefined) {
      return { tree: undefined, errors };
    }
    const tree = parseTree(this.#text, errors, {
      disallowComments: true,
      allowTrailingComma: false,
    });
    return { tree, errors };
  }

  /** V8 names no offset for an unexpected token; counted after the dropped byte order mark. */
  #jsonErrorOffset(message: string): number | undefined {
    const text = this.#text;
    const position = /at position (\d+)/.exec(message)?.[1];
    if (position === undefined) return undefined;
    return Math.min(Number(position) + (text.startsWith(BYTE_ORDER_MARK) ? 1 : 0), text.length);
  }

  static #startsValue(parent: OpenContainer | undefined, previous: string | undefined): boolean {
    if (parent === undefined) return true;
    return parent.isArray ? previous === "[" || previous === "," : previous === ":";
  }

  /** Token by token, for texts too deep for the tree; a repeated key counts last, as JSON.parse keeps it. */
  #spansAtPaths(paths: ReadonlyArray<ParseIssue["path"]>): Array<Span | undefined> {
    const indicesByPath = new Map<string, number[]>();
    paths.forEach((path, index) => {
      const key = JSON.stringify(path);
      indicesByPath.set(key, [...(indicesByPath.get(key) ?? []), index]);
    });
    const pathLengths = new Set(paths.map((path) => path.length));
    const spans: Array<Span | undefined> = paths.map(() => undefined);
    const open: OpenContainer[] = [];
    let previous: string | undefined;
    for (const token of this.#tokens()) {
      const parent = open.at(-1);
      if (token.first === "}" || token.first === "]") {
        const closed = open.pop();
        if (closed !== undefined) {
          for (const index of closed.named) spans[index] = { start: closed.start, end: token.end };
        }
      } else if (MapProblems.#startsValue(parent, previous)) {
        if (parent?.isArray) parent.readElement(previous === "[", token.start);
        const named = pathLengths.has(open.length)
          ? (indicesByPath.get(JSON.stringify(open.map(({ member }) => member))) ?? [])
          : [];
        const start = parent?.memberStart ?? token.start;
        if (token.first === "{" || token.first === "[") {
          const isArray = token.first === "[";
          open.push(new OpenContainer(isArray, start, named, token.start));
        } else {
          for (const index of named) spans[index] = { start, end: token.end };
        }
      } else if (token.first === '"' && parent !== undefined) {
        parent.readMember(token.value, token.start);
      }
      previous = token.first;
    }
    return spans;
  }

  /** Without a tree, what has no place (no path, no position V8 names) goes to the file's start. */
  #spansWithoutTree(issues: readonly ParseIssue[]): Span[] {
    const text = this.#text;
    const paths = issues.map(({ path }) => path);
    const atPaths = paths.some((path) => path.length > 0) ? this.#spansAtPaths(paths) : [];
    return issues.map((issue, index) => {
      if (issue.path.length > 0) return atPaths[index] ?? this.#span(undefined);
      const offset = this.#jsonErrorOffset(issue.message);
      if (offset === undefined) return this.#span(undefined);
      return { start: offset, end: Math.min(offset + 1, text.length) };
    });
  }

  static #relationshipsById(tree: Node): Map<string, Node> {
    const list = findNodeAtLocation(tree, ["relationships"]);
    return new Map(
      (list?.children ?? []).flatMap((child): Array<[string, Node]> => {
        const id = findNodeAtLocation(child, ["id"])?.value;
        return typeof id === "string" ? [[id, child]] : [];
      }),
    );
  }

  #semanticProblems(
    tree: Node | undefined,
    findings: readonly SemanticFinding[],
    severity: MapProblem["severity"],
  ): MapProblem[] {
    const relationships =
      tree === undefined ? new Map<string, Node>() : MapProblems.#relationshipsById(tree);
    return findings.map((finding) => {
      const node =
        finding.relationshipId === undefined
          ? undefined
          : relationships.get(finding.relationshipId);
      return {
        severity,
        message: finding.message,
        code: finding.rule,
        ...this.#span(node),
      };
    });
  }

  /** Every problem of the map text, each at the value it is about; an empty text has none. */
  all(): MapProblem[] {
    const text = this.#text;
    if (text.trim() === "") return [];
    const { tree, errors } = this.#syntaxTree();
    if (errors.length > 0) {
      return errors.map((error) => ({
        severity: "error",
        code: "json-unreadable",
        message: `Not valid JSON: ${MapProblems.#words(printParseErrorCode(error.error))}.`,
        start: error.offset,
        end: error.offset + Math.max(error.length, 1),
      }));
    }
    const parsed = parseDocumentText(text);
    if (!parsed.ok) {
      const issues = parsed.issues ?? [
        { code: "value-unreadable" as const, path: [], message: parsed.error },
      ];
      const spans =
        tree === undefined
          ? this.#spansWithoutTree(issues)
          : issues.map(({ path }) =>
              this.#span(path.length > 0 ? findNodeAtLocation(tree, [...path]) : undefined),
            );
      return issues.map((issue, index) => {
        const where = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
        return {
          severity: "error",
          code: issue.code,
          message: `${where}${issue.message}`,
          ...spans[index]!,
        };
      });
    }
    const report = ContextMap.of(parsed.document).validate();
    return [
      ...this.#semanticProblems(tree, report.errors, "error"),
      ...this.#semanticProblems(tree, report.warnings, "warning"),
    ];
  }
}
