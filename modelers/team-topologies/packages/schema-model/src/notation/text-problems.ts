/**
 * What is wrong with a document text, located in it (guide §13.5): errors where it is no valid
 * diagram, warnings where it opens but loses something.
 */

import {
  createScanner,
  findNodeAtLocation,
  parseTree,
  printParseErrorCode,
  type Node,
  type ParseError,
} from "jsonc-parser";
import { DocumentParser, MAX_NESTING_DEPTH, type DocumentIssue } from "../schema.js";
import { Topology } from "../topology.js";
import type { TtDocument } from "../types.js";

/** What kind of problem a text has, `<subject>-<problem>` as the suite's finding codes are named. */
type TextProblemCode =
  | DocumentIssue["code"]
  | "json-unreadable"
  | "annotation-target-not-found"
  | "annotation-target-not-allowed";

export interface DocumentProblem {
  readonly code: TextProblemCode;
  readonly severity: "error" | "warning";
  readonly message: string;
  /** Where in the text, as a character offset and length. */
  readonly offset: number;
  readonly length: number;
}

/** jsonc-parser's error names (its codes are a const enum, unreadable under isolatedModules). */
const SYNTAX_ERRORS: Readonly<Record<string, string>> = {
  InvalidSymbol: "unexpected character",
  InvalidNumberFormat: "invalid number",
  PropertyNameExpected: "expected a property name in double quotes",
  ValueExpected: "expected a value",
  ColonExpected: "expected a colon",
  CommaExpected: "expected a comma",
  CloseBraceExpected: "expected a closing brace",
  CloseBracketExpected: "expected a closing bracket",
  EndOfFileExpected: "expected the end of the file",
  InvalidCommentToken: "comments are not allowed",
  UnexpectedEndOfComment: "comments are not allowed",
  UnexpectedEndOfString: "unterminated string",
  UnexpectedEndOfNumber: "unterminated number",
  InvalidUnicode: "invalid Unicode escape",
  InvalidEscapeCharacter: "invalid escape character",
  InvalidCharacter: "invalid character in a string",
};

const NO_VALUE: DocumentProblem = {
  code: "json-unreadable",
  severity: "error",
  message: "Not valid JSON: expected a value.",
  offset: 0,
  length: 1,
};

/** A path into the known fields has at most four keys; a nesting issue's first four name its field. */
const LABELLED_KEYS = 4;

/** jsonc-parser's tree parser overflows the stack a few thousand levels down. */
const TREE_PARSER_NESTING_LIMIT = 1_000;

/** What is wrong with a document text, each problem located in the text. */
export class TextProblems {
  readonly #text: string;

  constructor(text: string) {
    this.#text = text;
  }

  static #syntaxProblem({ error, offset, length }: ParseError): DocumentProblem {
    return {
      code: "json-unreadable",
      severity: "error",
      message: `Not valid JSON: ${SYNTAX_ERRORS[printParseErrorCode(error)] ?? "unexpected input"}.`,
      offset,
      length: Math.max(length, 1),
    };
  }

  /** The value at `path`, or the closest object or array above it when the value is missing. */
  static #located(
    tree: Node,
    path: readonly (string | number)[],
  ): { offset: number; length: number } {
    for (let depth = path.length; depth >= 0; depth -= 1) {
      const node = findNodeAtLocation(tree, path.slice(0, depth));
      if (!node) continue;
      // A missing field points at the object that lacks it: its opening brace, not the whole block.
      if (depth < path.length && (node.type === "object" || node.type === "array")) {
        return { offset: node.offset, length: 1 };
      }
      return { offset: node.offset, length: Math.max(node.length, 1) };
    }
    return { offset: 0, length: 1 };
  }

  static #pathLabel(path: readonly (string | number)[]): string {
    const label = path
      .slice(0, LABELLED_KEYS)
      .reduce<string>(
        (text, key) =>
          typeof key === "number" ? `${text}[${key}]` : text ? `${text}.${key}` : key,
        "",
      );
    return path.length > LABELLED_KEYS ? `${label}…` : label;
  }

  static #issueMessage(issue: DocumentIssue): string {
    const where = TextProblems.#pathLabel(issue.path);
    return where ? `${where}: ${issue.message}` : issue.message;
  }

  static #issueProblem(tree: Node, issue: DocumentIssue): DocumentProblem {
    return {
      code: issue.code,
      severity: "error",
      message: TextProblems.#issueMessage(issue),
      ...TextProblems.#located(tree, issue.path),
    };
  }

  /**
   * The first bracket beyond `limit`, read with jsonc-parser's scanner so strings end where its tree
   * parser ends them; a bracket closes only its own kind, as the tree parser nests on past others.
   */
  #offsetBeyondNesting(limit: number): number | undefined {
    const text = this.#text;
    const scanner = createScanner(text, true);
    const closingBrackets: string[] = [];
    for (scanner.scan(); scanner.getTokenOffset() < text.length; scanner.scan()) {
      const offset = scanner.getTokenOffset();
      const firstCharacter = text[offset];
      if (firstCharacter === "{" || firstCharacter === "[") {
        closingBrackets.push(firstCharacter === "{" ? "}" : "]");
        if (closingBrackets.length > limit) return offset;
      } else if (firstCharacter === closingBrackets[closingBrackets.length - 1]) {
        closingBrackets.pop();
      }
    }
    return undefined;
  }

  /** Where JSON.parse failed: V8 names the offset only in its message. */
  #jsonParseErrorOffset(reason: string): number {
    const position = /at position (\d+)/.exec(reason)?.[1];
    return position === undefined ? 0 : Math.min(Number(position), this.#text.length);
  }

  /**
   * Without a tree a path has no place in the text: every problem points at the first bracket
   * beyond the limit, and each message is listed once rather than per container.
   */
  #problemsWithoutTree(): DocumentProblem[] {
    let value: unknown;
    try {
      value = JSON.parse(this.#text);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      const offset = this.#jsonParseErrorOffset(reason);
      return [
        {
          code: "json-unreadable",
          severity: "error",
          message: `Not valid JSON: ${reason}`,
          offset,
          length: 1,
        },
      ];
    }
    const result = new DocumentParser(value).result();
    if (result.ok) return [];
    const offset = this.#offsetBeyondNesting(MAX_NESTING_DEPTH) ?? 0;
    const codes = new Map(
      result.issues.map((issue) => [TextProblems.#issueMessage(issue), issue.code]),
    );
    return [...codes].map(([message, code]) => ({
      code,
      severity: "error",
      message,
      offset,
      length: 1,
    }));
  }

  /** Connectors the diagram drops on open, as the renderer's importer warns about them. */
  static #attachmentWarnings(document: TtDocument, tree: Node): DocumentProblem[] {
    return Topology.of(document)
      .annotationsWithoutTarget()
      .map(({ annotation, index, targetIsAnnotation }) => {
        const target = annotation.attachedTo;
        const reason = targetIsAnnotation
          ? `is attached to the annotation "${target}"; an annotation attaches only to a team, an interaction or a flow, so its connector is dropped.`
          : `is attached to "${target}", which is not in the diagram, so its connector is dropped.`;
        return {
          code: targetIsAnnotation
            ? "annotation-target-not-allowed"
            : "annotation-target-not-found",
          severity: "warning" as const,
          message: `Annotation "${annotation.id}" ${reason}`,
          ...TextProblems.#located(tree, ["annotations", index, "attachedTo"]),
        };
      });
  }

  all(): DocumentProblem[] {
    const text = this.#text;
    // A blank file is a new, empty diagram (the webview reads it the same way).
    if (text.trim() === "") return [];
    if (this.#offsetBeyondNesting(TREE_PARSER_NESTING_LIMIT) !== undefined) {
      return this.#problemsWithoutTree();
    }
    const errors: ParseError[] = [];
    const tree = parseTree(text, errors, { disallowComments: true, allowTrailingComma: false });
    if (errors.length > 0) return errors.map(TextProblems.#syntaxProblem);
    if (!tree) return [NO_VALUE];
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return [
        {
          code: "json-unreadable",
          severity: "error",
          message: `Not valid JSON: ${reason}`,
          offset: 0,
          length: 1,
        },
      ];
    }
    const result = new DocumentParser(value).result();
    if (!result.ok) return result.issues.map((issue) => TextProblems.#issueProblem(tree, issue));
    return TextProblems.#attachmentWarnings(result.document, tree);
  }
}
