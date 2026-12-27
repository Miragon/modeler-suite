import type { StoryDocumentRefusal } from "egon-core/document";
import { StoryContent } from "../story-content.js";
import type { DocumentProblemCode } from "./findings.js";

type NamedStep = string | number;

/** The codes of the reasons that name the problem whatever value they are about. */
const CODE_OF_REASON: Readonly<Record<string, DocumentProblemCode>> = Object.freeze({
  "nested-too-deep": "value-nesting-outside-limits",
  "groups-nested-too-deep": "group-nesting-outside-limits",
  "position-out-of-range": "position-outside-limits",
  "duplicate-element-id": "id-duplicate",
  "reserved-element-id": "id-reserved",
  "unsupported-element-type": "type-unknown",
  "too-few-waypoints": "waypoints-unreadable",
  "not-positive": "size-unreadable",
});

/** What an element field of the wrong kind is called, by the field; any other is a property. */
const CODE_OF_ELEMENT_FIELD: Readonly<Record<string, DocumentProblemCode>> = Object.freeze({
  x: "position-unreadable",
  y: "position-unreadable",
  width: "size-unreadable",
  height: "size-unreadable",
  waypoints: "waypoints-unreadable",
  version: "version-unreadable",
  info: "description-unreadable",
});

/** The element fields that must hold a text with something in it, by what their refusal means. */
interface RequiredTextCodes {
  readonly absent: DocumentProblemCode;
  readonly empty: DocumentProblemCode;
  readonly wrongKind: DocumentProblemCode;
}

/** A type that is no text is no element type the format knows, as the suite always reported it. */
const CODES_OF_REQUIRED_TEXT: Readonly<Record<string, RequiredTextCodes>> = Object.freeze({
  id: { absent: "id-missing", empty: "id-empty", wrongKind: "id-unreadable" },
  type: { absent: "type-missing", empty: "type-empty", wrongKind: "type-unknown" },
  source: { absent: "source-missing", empty: "source-empty", wrongKind: "source-unreadable" },
  target: { absent: "target-missing", empty: "target-empty", wrongKind: "target-unreadable" },
});

const CODE_OF_STORY_FIELD: Readonly<Record<string, DocumentProblemCode>> = Object.freeze({
  title: "title-unreadable",
  description: "description-unreadable",
  version: "version-unreadable",
  scope: "scope-unreadable",
  businessObjects: "elements-missing",
});

const ICON_SET_KEYS: readonly string[] = Object.freeze(["iconSet", "domain", "config"]);
const STORY_KEYS: readonly string[] = Object.freeze(["domainStory", "dst"]);

/**
 * The suite's code (`<subject>-<problem>`) of a refusal of egon-core's import: its reason where
 * that names the problem, else the value its path leads to. A reason a later egon-core adds is
 * read by the value too.
 */
export class RefusalCode {
  readonly #refusal: StoryDocumentRefusal;
  readonly #document: unknown;

  /** `document` is the text's JSON value, `undefined` for a text that is no JSON. */
  constructor(refusal: StoryDocumentRefusal, document: unknown) {
    this.#refusal = refusal;
    this.#document = document;
  }

  code(): DocumentProblemCode {
    const { reason } = this.#refusal;
    const steps = StoryContent.withinDocument(this.#refusal.path).filter(
      (step): step is NamedStep => typeof step !== "object",
    );
    const byReason = CODE_OF_REASON[reason];
    if (byReason) return byReason;
    if (reason === "invalid-json") return RefusalCode.#unreadableJson(steps);
    if (reason === "unrecognized-format") return this.#unrecognized();
    return this.#ofValue(steps);
  }

  /** The whole text is no JSON, or a level an old file wrote as JSON text. */
  static #unreadableJson(steps: readonly NamedStep[]): DocumentProblemCode {
    if (steps.length === 0) return "json-unreadable";
    return ICON_SET_KEYS.includes(String(steps[0])) ? "icon-set-unreadable" : "story-unreadable";
  }

  /**
   * A value in none of the shapes egon.io wrote: the document, or its story. A story written as
   * JSON text must hold a list of elements, so a story object there is no story either.
   */
  #unrecognized(): DocumentProblemCode {
    const { path } = this.#refusal;
    const value = RefusalCode.#valueAt(this.#document, path);
    const inDocument = StoryContent.withinDocument(path);
    if (inDocument.length === 0) {
      return StoryContent.isRecord(value) ? "story-missing" : "document-unreadable";
    }
    if (typeof inDocument.at(-1) === "object") return "story-unreadable";
    return StoryContent.isRecord(value) && !("businessObjects" in value)
      ? "elements-missing"
      : "story-unreadable";
  }

  /** A value of the wrong kind, named by where it stands: the icon set, an element, the story. */
  #ofValue(steps: readonly NamedStep[]): DocumentProblemCode {
    const [first, second] = steps;
    if (typeof first === "string" && ICON_SET_KEYS.includes(first)) return "icon-set-unreadable";
    const element = RefusalCode.#elementIndex(steps);
    if (element !== undefined) {
      const field = steps[element + 1];
      if (field === undefined) return "element-unreadable";
      const requiredText = CODES_OF_REQUIRED_TEXT[String(field)];
      if (requiredText) return this.#requiredTextCode(requiredText);
      return CODE_OF_ELEMENT_FIELD[String(field)] ?? "property-unreadable";
    }
    if (typeof first === "string" && STORY_KEYS.includes(first) && typeof second === "string") {
      return CODE_OF_STORY_FIELD[second] ?? "story-unreadable";
    }
    return "document-unreadable";
  }

  /**
   * egon-core refuses an id, type, source or target alike whether it is absent or of the wrong
   * kind (`not-a-string`); the value the path leads to tells them apart. As egon-core reads a
   * file, `null` is absent.
   */
  #requiredTextCode(codes: RequiredTextCodes): DocumentProblemCode {
    if (this.#refusal.reason === "empty-string") return codes.empty;
    const value = RefusalCode.#valueAt(this.#document, this.#refusal.path);
    return value === undefined || value === null ? codes.absent : codes.wrongKind;
  }

  /**
   * Where the path enters an element: an index of the bare element list, or of the
   * `businessObjects`, `domainStory` or `dst` list.
   */
  static #elementIndex(steps: readonly NamedStep[]): number | undefined {
    const index = steps.findIndex(
      (step, position) =>
        typeof step === "number" &&
        (position === 0 ||
          ["businessObjects", ...STORY_KEYS].includes(String(steps[position - 1]))),
    );
    return index === -1 ? undefined : index;
  }

  /** The value a path leads to, through levels written as JSON text. */
  static #valueAt(document: unknown, path: StoryDocumentRefusal["path"]): unknown {
    let value = document;
    for (const step of path) {
      if (typeof step === "object") {
        value = typeof value === "string" ? StoryContent.decodedJson(value) : undefined;
      } else if (typeof step === "number") {
        value = Array.isArray(value) ? (value[step] as unknown) : undefined;
      } else {
        value = StoryContent.isRecord(value) ? value[step] : undefined;
      }
    }
    return value;
  }
}
