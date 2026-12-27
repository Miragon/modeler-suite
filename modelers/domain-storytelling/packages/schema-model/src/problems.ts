import { checkStoryDocumentText, type StoryDocumentRefusal } from "egon-core/document";
import { EGN_VERSION } from "./egn.js";
import { DocumentPlaces } from "./problems/document-places.js";
import { FindingText, type DocumentProblem, type Located } from "./problems/findings.js";
import { RefusalCode } from "./problems/refusal-code.js";
import { StoryContent } from "./story-content.js";

export {
  DOCUMENT_PROBLEM_CODES,
  type DocumentPosition,
  type DocumentProblem,
  type DocumentProblemCode,
} from "./problems/findings.js";

const VERSION_PATTERN = /^(\d+)\.(\d+)\.(\d+)$/;

/**
 * A text as egon-core's import judges it (`checkStoryDocumentText` of `egon-core/document`): the
 * one reason it refuses the text, as an error at the place the refusal names, or, for a text it
 * takes, a version it does not know as a warning.
 */
class StoryDocumentCheck {
  readonly #text: string;
  readonly #findingText: FindingText;

  constructor(text: string) {
    this.#text = text;
    this.#findingText = new FindingText(text);
  }

  problems(): DocumentProblem[] {
    const refusal = checkStoryDocumentText(this.#text);
    const document = StoryDocumentCheck.#parsed(this.#text);
    if (refusal) {
      const code = new RefusalCode(refusal, document).code();
      return [this.#findingText.problem(code, "error", refusal.message, this.#placeOf(refusal))];
    }
    return this.#versionProblems(document);
  }

  static #parsed(text: string): unknown {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return undefined;
    }
  }

  /** egon-core's message names the place in EGN 4.0.0 terms; the finding marks it in the text. */
  #placeOf({ reason, path }: StoryDocumentRefusal): Located {
    const places = new DocumentPlaces(this.#text);
    if (reason === "invalid-json" && path.length === 0) return places.syntaxError();
    if (reason === "nested-too-deep") return places.nesting(path);
    return places.value(path);
  }

  /** egon-core takes any version; one past what it writes may hold what saving drops. */
  #versionProblems(document: unknown): DocumentProblem[] {
    const version = StoryContent.read(document)?.version;
    if (version === undefined || typeof version.value !== "string") return [];
    if (!StoryDocumentCheck.#isUnknownVersion(version.value)) return [];
    const message = `EGN ${version.value} is not a version this editor knows (it writes EGN ${EGN_VERSION}): saving may drop what that version adds.`;
    const place = new DocumentPlaces(this.#text).value(version.path);
    return [this.#findingText.problem("version-unknown", "warning", message, place)];
  }

  /** Whether `version` is past the one this editor writes, or not a version at all. */
  static #isUnknownVersion(version: string): boolean {
    const parts = VERSION_PATTERN.exec(version)?.slice(1).map(Number);
    if (!parts) return true;
    const written = EGN_VERSION.split(".").map(Number);
    for (const [index, part] of parts.entries()) {
      const writtenPart = written[index] ?? 0;
      if (part !== writtenPart) return part > writtenPart;
    }
    return false;
  }
}

/**
 * What keeps a text from opening as a domain story, or may lose some of it, at the spot it refers
 * to, for an editor's problem list. The error is the one reason egon-core's import refuses the
 * text, with its message, as the import stops at the first; a newer version is a warning. A blank
 * text opens as the empty story and has none.
 */
export function documentProblems(text: string): DocumentProblem[] {
  if (text.trim() === "") return [];
  return new StoryDocumentCheck(text).problems();
}
