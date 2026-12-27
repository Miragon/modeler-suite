import type { Finding } from "@miragon/modeler-api";
import {
  createScanner,
  findNodeAtLocation,
  parseTree,
  printParseErrorCode,
  type Node,
  type ParseError,
} from "jsonc-parser";
import { documentFromText } from "../new-model.js";
import {
  MAX_NESTING_DEPTH,
  documentIssues,
  loadDocument,
  type DocumentIssueCode,
} from "../serialize.js";
import type { ValueChainDocument } from "../types.js";

/** A finding of the text: a document issue, or text that is no JSON. */
export type DocumentFindingCode = DocumentIssueCode | "json-unreadable";

/** A finding located by character offset, before it is counted in lines and columns. */
interface LocatedProblem {
  readonly code: DocumentFindingCode;
  readonly message: string;
  readonly offset: number;
  readonly length: number;
}

/** jsonc-parser overflows the stack about 2,500 levels down: deeper texts JSON.parse reads alone. */
const TREE_PARSER_NESTING_LIMIT = 1_000;

/**
 * A `.vc` text, read once: the findings that keep it from opening, at their spots, and the diagram
 * it describes. A blank text is an empty diagram.
 */
export class DocumentText {
  readonly #text: string;
  readonly #problems: readonly LocatedProblem[];
  readonly #document: ValueChainDocument | undefined;

  constructor(text: string) {
    this.#text = text;
    if (text.trim() === "") {
      this.#problems = [];
      this.#document = documentFromText(text);
      return;
    }
    const { problems, data } = DocumentText.#read(text);
    this.#problems = problems;
    this.#document = problems.length === 0 ? loadDocument(data) : undefined;
  }

  /** The diagram the text describes; `undefined` while it has a finding. */
  document(): ValueChainDocument | undefined {
    return this.#document;
  }

  /** Each finding as an error, with its range in lines and columns counted from 1. */
  findings(): Finding[] {
    return this.#problems.map((problem) => {
      const start = this.#position(problem.offset);
      const end = this.#position(problem.offset + problem.length);
      return {
        code: problem.code,
        severity: "error",
        message: problem.message,
        line: start.line,
        column: start.column,
        endLine: end.line,
        endColumn: end.column,
      };
    });
  }

  #position(offset: number): { readonly line: number; readonly column: number } {
    const before = this.#text.slice(0, offset);
    const line = before.split("\n").length;
    return { line, column: offset - (before.lastIndexOf("\n") + 1) + 1 };
  }

  static #read(text: string): { problems: readonly LocatedProblem[]; data?: unknown } {
    let tree: Node | undefined;
    if (DocumentText.#offsetBeyondNesting(text, TREE_PARSER_NESTING_LIMIT) === undefined) {
      const errors: ParseError[] = [];
      tree = parseTree(text, errors, { disallowComments: true, allowTrailingComma: false });
      if (errors.length > 0 || !tree) {
        return {
          problems: errors.map((error) => ({
            code: "json-unreadable",
            message: DocumentText.#syntaxMessage(error),
            offset: error.offset,
            length: error.length,
          })),
        };
      }
    }
    let data: unknown;
    try {
      data = JSON.parse(text) as unknown;
    } catch (error) {
      // A broken text too deep for the tree parser, or one the tree parser reads but JSON does not.
      const reason = error instanceof Error ? error.message : String(error);
      const offset = DocumentText.#jsonParseErrorOffset(reason, text);
      return {
        problems: [
          {
            code: "json-unreadable",
            message: `Invalid JSON: ${reason}`,
            offset,
            length: offset < text.length ? 1 : 0,
          },
        ],
      };
    }
    const issues = documentIssues(data);
    if (tree === undefined) {
      // Without a tree the finding sits at the first bracket beyond the limit.
      const offset = DocumentText.#offsetBeyondNesting(text, MAX_NESTING_DEPTH) ?? 0;
      return {
        problems: issues.map(({ code, message }) => ({ code, message, offset, length: 1 })),
        data,
      };
    }
    const problems = issues.map(({ code, message, path }) => {
      const node = DocumentText.#locate(tree, path);
      const whole = node === tree;
      return { code, message, offset: node.offset, length: whole ? 1 : node.length };
    });
    return { problems, data };
  }

  /** "PropertyNameExpected" -> "Property name expected". */
  static #syntaxMessage(error: ParseError): string {
    const words = printParseErrorCode(error.error)
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase();
    return `Invalid JSON: ${words.charAt(0).toUpperCase()}${words.slice(1)}.`;
  }

  /**
   * The node a finding points at: the deepest part of `path` the text has. An object or array is
   * marked by its key, not by all of its lines.
   */
  static #locate(tree: Node, path: readonly (string | number)[]): Node {
    for (let length = path.length; length > 0; length--) {
      const node = findNodeAtLocation(tree, [...path.slice(0, length)]);
      if (!node) continue;
      const key = node.parent?.type === "property" ? node.parent.children?.[0] : undefined;
      return key && (node.type === "object" || node.type === "array") ? key : node;
    }
    return tree;
  }

  /**
   * The offset of the first bracket beyond `limit`, read with jsonc-parser's scanner and its rule
   * that a bracket closes only its own kind, so the depth is never below the tree parser's.
   */
  static #offsetBeyondNesting(text: string, limit: number): number | undefined {
    const scanner = createScanner(text, true);
    const closingBrackets: string[] = [];
    for (scanner.scan(); scanner.getTokenOffset() < text.length; scanner.scan()) {
      const offset = scanner.getTokenOffset();
      const firstCharacter = text[offset];
      if (firstCharacter === "{" || firstCharacter === "[") {
        closingBrackets.push(firstCharacter === "{" ? "}" : "]");
        if (closingBrackets.length > limit) return offset;
      } else if (firstCharacter === closingBrackets.at(-1)) {
        closingBrackets.pop();
      }
    }
    return undefined;
  }

  /** Where JSON.parse failed: V8 names the offset only in its message. */
  static #jsonParseErrorOffset(reason: string, text: string): number {
    const position = /at position (\d+)/.exec(reason)?.[1];
    return position === undefined ? 0 : Math.min(Number(position), text.length);
  }
}
