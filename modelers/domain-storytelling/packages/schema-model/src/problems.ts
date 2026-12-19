import { parseTree, printParseErrorCode, type Node, type ParseError } from "jsonc-parser";
import { FindingText, Place, type DocumentProblem } from "./problems/findings.js";
import { NESTING_LIMIT, ValueNesting } from "./problems/nesting.js";
import { StoryChecks } from "./problems/story.js";

export {
  DOCUMENT_PROBLEM_CODES,
  type DocumentPosition,
  type DocumentProblem,
  type DocumentProblemCode,
} from "./problems/findings.js";

const PARSE_OPTIONS = { disallowComments: true, allowTrailingComma: false } as const;

/** A text read as JSON: its tree, or the reasons it is no JSON. */
class JsonSyntax {
  readonly #text: string;

  constructor(text: string) {
    this.#text = text;
  }

  read(): { root?: Node; value?: unknown; problems: DocumentProblem[] } {
    const text = new FindingText(this.#text);
    const errors: ParseError[] = [];
    let root: Node | undefined;
    try {
      root = parseTree(this.#text, errors, PARSE_OPTIONS);
    } catch {
      // jsonc-parser descends one call per level: a text nested thousands deep overflows its stack.
      root = undefined;
    }
    const problems = errors.map((error) =>
      text.problem("json-unreadable", "error", JsonSyntax.#message(error), error),
    );
    if (problems.length > 0) return { problems };
    let value: unknown;
    try {
      value = JSON.parse(this.#text);
    } catch (error) {
      problems.push(
        text.problem(
          "json-unreadable",
          "error",
          `Invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
          text.firstLine(),
        ),
      );
      return { problems };
    }
    return root ? { root, value, problems } : { value, problems };
  }

  /** "CloseBraceExpected" -> "Close brace expected". */
  static #message(error: ParseError): string {
    const words = printParseErrorCode(error.error)
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase();
    return `Invalid JSON: ${words.charAt(0).toUpperCase()}${words.slice(1)}.`;
  }
}

/**
 * What keeps a text from opening as a domain story, or may lose some of it, at the spot it refers
 * to, for an editor's problem list. It checks what egon-core's import checks, so a text with no
 * error opens and a text with one does not: JSON syntax, how deep its values nest, the shape of
 * the document in each of the formats egon.io wrote, the story's fields and icon set, every
 * element's id, type, fields and place, the line of every activity and connection the import
 * keeps, and how deep its groups nest. A newer version is a warning. A blank text opens as the empty story and has none.
 */
export function documentProblems(text: string): DocumentProblem[] {
  if (text.trim() === "") return [];
  const { root, value, problems } = new JsonSyntax(text).read();
  if (problems.length > 0) return problems;
  if (new ValueNesting(value, 1).exceedsLimit()) {
    const findingText = new FindingText(text);
    return [
      findingText.problem(
        "value-nesting-outside-limits",
        "error",
        `A value lies more than ${NESTING_LIMIT} levels deep, deeper than the editor reads.`,
        findingText.bracketDeeperThan(NESTING_LIMIT) ?? findingText.firstLine(),
      ),
    ];
  }
  const place = root ? Place.root(problems, text, root) : Place.untraced(problems, text);
  new StoryChecks(place).check(value);
  return problems;
}
