import type { StoryDocumentPath } from "egon-core/document";
import { SequenceNumbers } from "../sequence-numbers.js";
import type { JsonRecord, StoryContent, UnreadKind } from "../story-content.js";
import {
  ACTIVITY,
  ACTOR,
  ANNOTATION,
  ANNOTATION_LINK,
  GROUP,
  WORK_OBJECT,
  StoryElements,
  type ConnectionEnd,
} from "../story-elements.js";
import type { DocumentProblemCode } from "./findings.js";

/** What the import changes of a story, at the path of the value that is lost. */
export interface ImportLoss {
  readonly code: DocumentProblemCode;
  readonly message: string;
  readonly path: StoryDocumentPath;
}

const KIND_OF_TYPE: readonly (readonly [string, string])[] = Object.freeze([
  [ACTOR, "actor"],
  [WORK_OBJECT, "work object"],
  [ACTIVITY, "activity"],
  [ANNOTATION_LINK, "annotation link"],
  [GROUP, "group"],
  [ANNOTATION, "annotation"],
] as const);

const VERB_OF_END: Readonly<Record<ConnectionEnd, string>> = Object.freeze({
  source: "starts at",
  target: "leads to",
});

const MESSAGE_OF_UNREAD: Readonly<Record<UnreadKind, string>> = Object.freeze({
  entry:
    "This entry has no type, so it is no element of the story: the canvas leaves it out, and saving drops it.",
  field:
    "An entry without a type states only the story's description or version: saving drops this value.",
  description:
    "A later entry states the story's description again, and the canvas shows that one: saving drops this one.",
  story:
    "The file holds a newer story beside this one, and the canvas shows that one: saving drops this one.",
  "icon-set":
    "The file holds a newer icon set beside this one, and the canvas shows that one: saving drops this one.",
});

/**
 * What a text loses once egon-core's import has repaired it and the story is saved: the import
 * reports the connections it drops in its `warnings` only, by their ids, and the rest not at all
 * (its ADR DOC-2). A repair that changes nothing a user of egon.io could see is none: a number on
 * an activity that starts at no actor was never drawn, and 0 stands for no number.
 */
export class ImportLosses {
  readonly #content: StoryContent;
  readonly #elements: StoryElements;

  constructor(content: StoryContent) {
    this.#content = content;
    this.#elements = new StoryElements(content.elements);
  }

  /** The elements' losses in the order of the document, then the values it reads past. */
  all(): ImportLoss[] {
    const groupsInThemselves = this.#elements.groupsInThemselves();
    const numbers = new SequenceNumbers(this.#elements.keptConnections(ACTIVITY), this.#elements);
    const ofElements = this.#content.statedElements.flatMap(({ value: element, path }) =>
      StoryElements.isConnection(element)
        ? [...this.#endsNotFound(element, path), ...this.#numberReplaced(element, path, numbers)]
        : this.#groupLost(element, path, groupsInThemselves),
    );
    const unread = this.#content.unread.map(({ kind, path }) => ({
      code: "value-ignored" as const,
      message: MESSAGE_OF_UNREAD[kind],
      path,
    }));
    return [...ofElements, ...unread];
  }

  #endsNotFound(connection: JsonRecord, path: StoryDocumentPath): ImportLoss[] {
    return this.#elements.unresolvedEnds(connection).map((end) => {
      const named = this.#elements.withId(connection[end]);
      const kind = ImportLosses.#kindOf(connection);
      const reason =
        named === undefined ? "which is not in the story" : "which is a connection itself";
      return {
        code: "connection-end-not-found",
        message: `${ImportLosses.#labelOf(connection)} ${VERB_OF_END[end]} "${connection[end]}", ${reason}: the canvas leaves the ${kind} out, and saving drops it.`,
        path: [...path, end],
      };
    });
  }

  #numberReplaced(
    activity: JsonRecord,
    path: StoryDocumentPath,
    numbers: SequenceNumbers,
  ): ImportLoss[] {
    const stated = activity["number"];
    const shown = numbers.of(activity);
    if (typeof stated !== "number" || stated === 0) return [];
    if (shown === undefined || shown === stated) return [];
    return [
      {
        code: "sequence-number-outside-limits",
        message: `${ImportLosses.#labelOf(activity)} has the sequence number ${stated}, which is no whole number from 1 to ${SequenceNumbers.HIGHEST}: the canvas shows it as ${shown}, and saving writes that.`,
        path: [...path, "number"],
      },
    ];
  }

  #groupLost(
    element: JsonRecord,
    path: StoryDocumentPath,
    groupsInThemselves: ReadonlySet<JsonRecord>,
  ): ImportLoss[] {
    const parent = element["parent"];
    if (!parent) return [];
    const label = ImportLosses.#labelOf(element);
    const outcome = "the canvas shows it outside any group, and saving drops the reference.";
    if (this.#elements.enclosingGroup(element) === undefined) {
      return [
        {
          code: "group-not-found",
          message: `${label} lies in "${parent}", which is no group of the story: ${outcome}`,
          path: [...path, "parent"],
        },
      ];
    }
    if (!groupsInThemselves.has(element)) return [];
    return [
      {
        code: "group-nesting-not-allowed",
        message: `${label} lies in "${parent}", and so in itself: ${outcome}`,
        path: [...path, "parent"],
      },
    ];
  }

  /** An element as a reader finds it: what it is, its name on one line and its id. */
  static #labelOf(element: JsonRecord): string {
    const name = StoryElements.oneLine(element["name"]);
    const kind = ImportLosses.#kindOf(element);
    return `The ${kind}${name === "" ? "" : ` "${name}"`} (${element["id"]})`;
  }

  static #kindOf(element: JsonRecord): string {
    return KIND_OF_TYPE.find(([type]) => StoryElements.isOfType(element, type))?.[1] ?? "element";
  }
}
