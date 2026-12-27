import { parseTree, type Node, type ParseError } from "jsonc-parser";
import type { StoryDocumentPath, StoryDocumentPathStep } from "egon-core/document";
import { StoryContent } from "../story-content.js";
import { FindingText, type Located } from "./findings.js";

const PARSE_OPTIONS = { disallowComments: true, allowTrailingComma: false } as const;

/** How deep egon-core reads an object or a list, the document being level 1. */
const NESTING_LIMIT = 1000;

/**
 * Where in a text the places egon-core names by a path are written: what a finding marks. A text
 * nested deeper than a tree parser descends has no tree: a value nested too deep is marked at the
 * first bracket that opens deeper than egon-core reads, found in one pass over the text, and any
 * other finding, or one inside a level written as JSON text, on the first line, so only the spot is
 * lost, never the finding.
 */
export class DocumentPlaces {
  readonly #findingText: FindingText;
  readonly #errors: ParseError[] = [];
  readonly #root: Node | undefined;

  constructor(text: string) {
    this.#findingText = new FindingText(text);
    this.#root = DocumentPlaces.#tree(text, this.#errors);
  }

  static #tree(text: string, errors: ParseError[]): Node | undefined {
    try {
      return parseTree(text, errors, PARSE_OPTIONS);
    } catch {
      // jsonc-parser descends one call per level: a text nested thousands deep overflows its stack.
      return undefined;
    }
  }

  /** The first line, where a finding about the whole text points. */
  firstLine(): Located {
    return this.#findingText.firstLine();
  }

  /** The first spot a JSON reader stops at, for a text that is no JSON. */
  syntaxError(): Located {
    const [first] = this.#errors;
    return first ? { offset: first.offset, length: first.length } : this.firstLine();
  }

  /**
   * The value at `path`, or the deepest part of it the text has: a path whose last step names a
   * missing field marks the object that lacks it, and one that leads into JSON written inside a
   * string marks that string. An object or list is marked by its key, so a finding does not cover
   * all of its lines; one in a list is marked whole. The document itself, also one written as JSON
   * text, is marked on the first line.
   */
  value(path: StoryDocumentPath): Located {
    if (StoryContent.withinDocument(path).length === 0 || this.#root === undefined) {
      return this.firstLine();
    }
    const found = DocumentPlaces.#deepest(this.#root, path);
    const key = found.parent?.type === "property" ? found.parent.children?.[0] : undefined;
    const marked = key && (found.type === "object" || found.type === "array") ? key : found;
    return { offset: marked.offset, length: marked.length };
  }

  /** The opening bracket of the value at `path`, which lies deeper than egon-core reads. */
  nesting(path: StoryDocumentPath): Located {
    if (this.#root === undefined) {
      const intoJsonText = path.some((step) => typeof step === "object");
      return (
        (intoJsonText ? undefined : this.#findingText.bracketDeeperThan(NESTING_LIMIT)) ??
        this.firstLine()
      );
    }
    const found = DocumentPlaces.#deepest(this.#root, path);
    return found.type === "object" || found.type === "array"
      ? { offset: found.offset, length: 1 }
      : { offset: found.offset, length: found.length };
  }

  static #deepest(root: Node, path: StoryDocumentPath): Node {
    let node = root;
    for (const step of path) {
      const next = DocumentPlaces.#child(node, step);
      if (next === undefined) return node;
      node = next;
    }
    return node;
  }

  /** As `JSON.parse` reads a key written twice, the later one counts. */
  static #child(node: Node, step: StoryDocumentPathStep): Node | undefined {
    if (typeof step === "object") return undefined;
    if (typeof step === "number") return node.type === "array" ? node.children?.[step] : undefined;
    if (node.type !== "object") return undefined;
    let value: Node | undefined;
    for (const property of node.children ?? []) {
      if (property.children?.[0]?.value === step) value = property.children[1];
    }
    return value;
  }
}
