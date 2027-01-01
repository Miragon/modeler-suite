import { ModelOutline, type Finding } from "@miragon/modeler-api";
import { checkStoryDocumentText } from "egon-core/document";
import { documentProblems } from "../problems.js";
import { SequenceNumbers } from "../sequence-numbers.js";
import { StoryContent, type JsonRecord, type StatedValue } from "../story-content.js";
import {
  ACTIVITY,
  ACTOR,
  ANNOTATION,
  ANNOTATION_LINK,
  GROUP,
  WORK_OBJECT,
  StoryElements,
} from "../story-elements.js";
import { STORY_SCOPE_FIELDS } from "../story-scope.js";

/** One sentence of a story: an activity from an actor, with what carries its work object on. */
export interface StorySentence {
  /** The sequence number the canvas shows; none for activities no numbered one leads to. */
  readonly number: number | undefined;
  /** "Moviegoer asks for Two seats at Cashier" */
  readonly text: string;
}

/**
 * A domain story's text: what keeps it from opening, and what a reader sees in it (the story's
 * title, description and scope, its actors and work objects, its activities as sentences in
 * sequence order, its groups and annotations). A text egon-core's import refuses has an empty
 * outline. The findings run egon-core's check once: VS Code asks for them on every pause in typing,
 * so only the outline reads the story.
 */
export class StoryReading {
  readonly #text: string;

  constructor(text: string) {
    this.#text = text;
  }

  /** The findings of `documentProblems`, as the contract counts their places: from 1. */
  findings(): Finding[] {
    return documentProblems(this.#text).map((problem) => ({
      code: problem.code,
      severity: problem.severity,
      message: problem.message,
      line: problem.start.line + 1,
      column: problem.start.character + 1,
      endLine: problem.end.line + 1,
      endColumn: problem.end.character + 1,
    }));
  }

  outline(): ModelOutline {
    return this.#storyOutline()?.outline() ?? new ModelOutline([]);
  }

  /** The story told in sequence order; none of a text the import refuses. */
  sentences(): readonly StorySentence[] {
    return this.#storyOutline()?.sentences() ?? [];
  }

  #storyOutline(): StoryOutline | undefined {
    if (checkStoryDocumentText(this.#text) !== undefined) return undefined;
    const content = StoryContent.read(JSON.parse(this.#text) as unknown);
    return content === undefined ? undefined : new StoryOutline(content);
  }
}

/** Elements filed under a key, each list in the order its elements came. */
class ElementsByKey {
  readonly #lists = new Map<unknown, JsonRecord[]>();

  add(key: unknown, element: JsonRecord): void {
    const list = this.#lists.get(key);
    if (list === undefined) this.#lists.set(key, [element]);
    else list.push(element);
  }

  get(key: unknown): readonly JsonRecord[] {
    return this.#lists.get(key) ?? [];
  }

  /** The elements under `key`, which leave the index. */
  take(key: unknown): readonly JsonRecord[] {
    const list = this.get(key);
    this.#lists.delete(key);
    return list;
  }
}

/** What a reader sees in a story the import takes. */
class StoryOutline {
  readonly #content: StoryContent;
  readonly #elements: StoryElements;

  constructor(content: StoryContent) {
    this.#content = content;
    this.#elements = new StoryElements(content.elements);
  }

  outline(): ModelOutline {
    const sections = [
      { title: "Story", lines: this.#story() },
      { title: "Actors", lines: this.#iconElements(ACTOR) },
      { title: "Work objects", lines: this.#iconElements(WORK_OBJECT) },
      {
        title: "Activities",
        lines: this.sentences().map(({ number, text }) =>
          number === undefined ? text : `${number}. ${text}`,
        ),
      },
      { title: "Groups", lines: this.#groups() },
      { title: "Annotations", lines: this.#annotations() },
    ];
    return new ModelOutline(sections.filter((section) => section.lines.length > 0));
  }

  sentences(): readonly StorySentence[] {
    return new StorySentences(this.#elements, this).all();
  }

  /** What a reader calls an element: its name on one line, or what it is. */
  nameOf(element: JsonRecord | undefined): string {
    if (element === undefined) return "(missing element)";
    const name = StoryElements.oneLine(element["name"]);
    if (name !== "") return name;
    const kind = StoryOutline.#kindOf(element);
    return kind === "" ? "(unnamed)" : `(unnamed ${kind})`;
  }

  #story(): string[] {
    const content = this.#content;
    const title = StoryOutline.#statedText(content.title);
    const description = StoryOutline.#statedText(content.description);
    const scope = content.scope?.value;
    const scopeValues = StoryContent.isRecord(scope)
      ? STORY_SCOPE_FIELDS.map(({ name }) => StoryElements.oneLine(scope[name])).filter(Boolean)
      : [];
    return [
      ...(title ? [`Title: ${title}`] : []),
      ...(description ? [`Description: ${description}`] : []),
      ...(scopeValues.length > 0 ? [`Scope: ${scopeValues.join(", ")}`] : []),
    ];
  }

  static #statedText(stated: StatedValue | undefined): string {
    return StoryElements.oneLine(stated?.value);
  }

  /** Actors or work objects by their icon and name, each with the group it lies in. */
  #iconElements(typePrefix: string): string[] {
    return this.#elements
      .ofType(typePrefix)
      .map((element) => {
        const group = this.#elements.withId(element["parent"]);
        const within = StoryElements.isOfType(group, GROUP) ? ` (in ${this.nameOf(group)})` : "";
        const name = StoryElements.oneLine(element["name"]) || "(unnamed)";
        return `${StoryOutline.#kindOf(element)}: ${name}${within}`;
      })
      .sort(StoryOutline.#byCodePoint);
  }

  #groups(): string[] {
    const membersOf = new ElementsByKey();
    for (const element of this.#content.elements) {
      if (!StoryElements.isOfType(element, ACTIVITY)) membersOf.add(element["parent"], element);
    }
    return this.#elements
      .ofType(GROUP)
      .map((group) => {
        const members = membersOf
          .get(group["id"])
          .map((member) => this.nameOf(member))
          .sort(StoryOutline.#byCodePoint);
        const name = this.nameOf(group);
        return members.length > 0 ? `${name}: ${members.join(", ")}` : name;
      })
      .sort(StoryOutline.#byCodePoint);
  }

  /** Each annotation's text, with the elements it is linked to. */
  #annotations(): string[] {
    const linkedTo = new ElementsByKey();
    for (const link of this.#elements.keptConnections(ANNOTATION_LINK)) {
      const [source, target] = [link["source"], link["target"]];
      const [sourceElement, targetElement] = [
        this.#elements.withId(source),
        this.#elements.withId(target),
      ];
      if (targetElement !== undefined) linkedTo.add(source, targetElement);
      if (sourceElement !== undefined && target !== source) linkedTo.add(target, sourceElement);
    }
    return this.#elements
      .ofType(ANNOTATION)
      .map((annotation) => {
        const text =
          StoryElements.oneLine(annotation["text"]) || StoryElements.oneLine(annotation["name"]);
        const on = linkedTo.get(annotation["id"]).map((element) => this.nameOf(element));
        const shown = text === "" ? "(empty annotation)" : text;
        return on.length > 0 ? `${shown} (on ${on.join(", ")})` : shown;
      })
      .sort(StoryOutline.#byCodePoint);
  }

  /** The icon an actor or work object shows (`domainStory:actorPerson` is a Person), or its kind. */
  static #kindOf(element: JsonRecord): string {
    const type = typeof element["type"] === "string" ? element["type"] : "";
    for (const [prefix, kind] of [
      [ACTOR, "actor"],
      [WORK_OBJECT, "work object"],
    ] as const) {
      if (type.startsWith(prefix)) return type.slice(prefix.length) || kind;
    }
    if (type.startsWith(GROUP)) return "group";
    if (type.startsWith(ANNOTATION)) return "annotation";
    return "";
  }

  static #byCodePoint(left: string, right: string): number {
    if (left === right) return 0;
    return left < right ? -1 : 1;
  }
}

/**
 * The activities of a story as sentences: each numbered activity in sequence order, with the
 * activities without a number that carry its work object on, as egon.io reads a story aloud
 * ("1. Moviegoer asks for Two seats at Cashier"). An activity no sentence takes up stands alone.
 */
class StorySentences {
  readonly #activities: readonly JsonRecord[];
  readonly #elements: StoryElements;
  readonly #outline: StoryOutline;
  readonly #numbers: SequenceNumbers;
  /** The activities without a number, by the element they start at. */
  readonly #onwardFrom = new ElementsByKey();
  readonly #taken = new Set<JsonRecord>();

  constructor(elements: StoryElements, outline: StoryOutline) {
    const activities = elements.keptConnections(ACTIVITY);
    this.#activities = activities;
    this.#elements = elements;
    this.#outline = outline;
    this.#numbers = new SequenceNumbers(activities, elements);
    for (const activity of activities) {
      if (this.#numbers.of(activity) === undefined)
        this.#onwardFrom.add(activity["source"], activity);
    }
  }

  all(): StorySentence[] {
    const numbered = this.#activities
      .filter((activity) => this.#numbers.of(activity) !== undefined)
      .sort(
        (left, right) =>
          (this.#numbers.of(left) ?? 0) - (this.#numbers.of(right) ?? 0) ||
          StorySentences.#compareIds(left, right),
      );
    const unnumbered = this.#activities
      .filter((activity) => this.#numbers.of(activity) === undefined)
      .sort(StorySentences.#compareIds);
    const notFromWorkObjects = unnumbered.filter((activity) => !this.#startsAtWorkObject(activity));
    return [...numbered, ...notFromWorkObjects, ...unnumbered].flatMap((activity) =>
      this.#taken.has(activity) ? [] : [this.#sentence(activity)],
    );
  }

  /**
   * A work object's onward activities leave the index once a sentence takes them up, so the
   * sentences read each activity once and the outline stays linear in the story's size.
   */
  #sentence(first: JsonRecord): StorySentence {
    const words = [this.#outline.nameOf(this.#elements.withId(first["source"]))];
    const pending = [first];
    this.#taken.add(first);
    for (let activity = pending.pop(); activity !== undefined; activity = pending.pop()) {
      const target = this.#elements.withId(activity["target"]);
      words.push(StoryElements.oneLine(activity["name"]) || "→", this.#outline.nameOf(target));
      if (!StoryElements.isOfType(target, WORK_OBJECT)) continue;
      const onward = this.#onwardFrom.take(target?.["id"]).filter((next) => !this.#taken.has(next));
      for (const next of onward) this.#taken.add(next);
      pending.push(...onward.reverse());
    }
    return { number: this.#numbers.of(first), text: words.join(" ") };
  }

  #startsAtWorkObject(activity: JsonRecord): boolean {
    return StoryElements.isOfType(this.#elements.withId(activity["source"]), WORK_OBJECT);
  }

  static #compareIds(left: JsonRecord, right: JsonRecord): number {
    const leftId = String(left["id"]);
    const rightId = String(right["id"]);
    if (leftId === rightId) return 0;
    return leftId < rightId ? -1 : 1;
  }
}
