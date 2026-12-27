import { ModelOutline, type Finding } from "@miragon/modeler-api";
import { checkStoryDocumentText } from "egon-core/document";
import { documentProblems } from "../problems.js";
import { StoryContent, type JsonRecord, type StatedValue } from "../story-content.js";

const ACTOR = "domainStory:actor";
const WORK_OBJECT = "domainStory:workObject";
const ACTIVITY = "domainStory:activity";
const ANNOTATION_LINK = "domainStory:connection";
const GROUP = "domainStory:group";
const ANNOTATION = "domainStory:textAnnotation";

const SCOPE_FIELDS: readonly string[] = Object.freeze([
  "granularity",
  "pointInTime",
  "domainPurity",
]);

/** The highest sequence number egon-core's import keeps (`MAX_SEQUENCE_NUMBER`). */
const MAX_SEQUENCE_NUMBER = 9999;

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
    if (checkStoryDocumentText(this.#text) !== undefined) return new ModelOutline([]);
    const content = StoryContent.read(JSON.parse(this.#text) as unknown);
    return content === undefined ? new ModelOutline([]) : new StoryOutline(content).outline();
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
  readonly #byId: ReadonlyMap<string, JsonRecord>;

  constructor(content: StoryContent) {
    this.#content = content;
    this.#byId = new Map(
      content.elements.flatMap((element) =>
        typeof element["id"] === "string" ? [[element["id"], element] as const] : [],
      ),
    );
  }

  outline(): ModelOutline {
    const sections = [
      { title: "Story", lines: this.#story() },
      { title: "Actors", lines: this.#iconElements(ACTOR) },
      { title: "Work objects", lines: this.#iconElements(WORK_OBJECT) },
      { title: "Activities", lines: new StorySentences(this.#retained(ACTIVITY), this).lines() },
      { title: "Groups", lines: this.#groups() },
      { title: "Annotations", lines: this.#annotations() },
    ];
    return new ModelOutline(sections.filter((section) => section.lines.length > 0));
  }

  /** What a reader calls an element: its name on one line, or what it is. */
  nameOf(element: JsonRecord | undefined): string {
    if (element === undefined) return "(missing element)";
    const name = StoryOutline.oneLine(element["name"]);
    if (name !== "") return name;
    const kind = StoryOutline.#kindOf(element);
    return kind === "" ? "(unnamed)" : `(unnamed ${kind})`;
  }

  elementWithId(id: unknown): JsonRecord | undefined {
    return typeof id === "string" ? this.#byId.get(id) : undefined;
  }

  static isOfType(element: JsonRecord | undefined, typePrefix: string): boolean {
    const type = element?.["type"];
    return typeof type === "string" && type.startsWith(typePrefix);
  }

  /** A text on one line: each run of white space becomes one space, and the ends go. */
  static oneLine(value: unknown): string {
    return typeof value === "string" ? value.replace(/\s+/gu, " ").trim() : "";
  }

  #story(): string[] {
    const content = this.#content;
    const title = StoryOutline.#statedText(content.title);
    const description = StoryOutline.#statedText(content.description);
    const scope = content.scope?.value;
    const scopeValues = StoryContent.isRecord(scope)
      ? SCOPE_FIELDS.map((field) => StoryOutline.oneLine(scope[field])).filter(Boolean)
      : [];
    return [
      ...(title ? [`Title: ${title}`] : []),
      ...(description ? [`Description: ${description}`] : []),
      ...(scopeValues.length > 0 ? [`Scope: ${scopeValues.join(", ")}`] : []),
    ];
  }

  static #statedText(stated: StatedValue | undefined): string {
    return StoryOutline.oneLine(stated?.value);
  }

  #elementsOf(typePrefix: string): JsonRecord[] {
    return this.#content.elements.filter((element) => StoryOutline.isOfType(element, typePrefix));
  }

  /**
   * The activities or annotation links the import keeps: as egon-core's
   * `pruneUnreferencedConnections` drops one, each end must name an element of the story that is
   * no activity or annotation link.
   */
  #retained(typePrefix: string): JsonRecord[] {
    return this.#elementsOf(typePrefix).filter(
      (connection) => this.#isEnd(connection["source"]) && this.#isEnd(connection["target"]),
    );
  }

  #isEnd(id: unknown): boolean {
    const element = this.elementWithId(id);
    return (
      element !== undefined &&
      !StoryOutline.isOfType(element, ACTIVITY) &&
      !StoryOutline.isOfType(element, ANNOTATION_LINK)
    );
  }

  /** Actors or work objects by their icon and name, each with the group it lies in. */
  #iconElements(typePrefix: string): string[] {
    return this.#elementsOf(typePrefix)
      .map((element) => {
        const group = this.elementWithId(element["parent"]);
        const within = StoryOutline.isOfType(group, GROUP) ? ` (in ${this.nameOf(group)})` : "";
        const name = StoryOutline.oneLine(element["name"]) || "(unnamed)";
        return `${StoryOutline.#kindOf(element)}: ${name}${within}`;
      })
      .sort(StoryOutline.#byCodePoint);
  }

  #groups(): string[] {
    const membersOf = new ElementsByKey();
    for (const element of this.#content.elements) {
      if (!StoryOutline.isOfType(element, ACTIVITY)) membersOf.add(element["parent"], element);
    }
    return this.#elementsOf(GROUP)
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
    for (const link of this.#retained(ANNOTATION_LINK)) {
      const [source, target] = [link["source"], link["target"]];
      const [sourceElement, targetElement] = [
        this.elementWithId(source),
        this.elementWithId(target),
      ];
      if (targetElement !== undefined) linkedTo.add(source, targetElement);
      if (sourceElement !== undefined && target !== source) linkedTo.add(target, sourceElement);
    }
    return this.#elementsOf(ANNOTATION)
      .map((annotation) => {
        const text =
          StoryOutline.oneLine(annotation["text"]) || StoryOutline.oneLine(annotation["name"]);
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
 * The sequence numbers the canvas shows for the activities the import keeps. egon-core's import
 * repairs them before it draws (`repairSequenceNumbers`, by `ActivitySequence.repairImport`), and
 * `egon-core/document` exports no reader of the result, so its rule stands here: only an activity
 * from an actor is numbered; its whole number from 1 to 9999 stays (duplicates included) and
 * reserves itself, and each other one from an actor takes the lowest number still free, in the
 * order of the document.
 */
class SequenceNumbers {
  readonly #numbers = new Map<JsonRecord, number>();

  constructor(activities: readonly JsonRecord[], outline: StoryOutline) {
    const fromActors = activities.filter((activity) =>
      StoryOutline.isOfType(outline.elementWithId(activity["source"]), ACTOR),
    );
    const reserved = new Set<unknown>(
      fromActors
        .map((activity) => activity["number"])
        .filter((number) => SequenceNumbers.#isSequenceNumber(number)),
    );
    let candidate = 1;
    for (const activity of fromActors) {
      const recorded = activity["number"];
      if (SequenceNumbers.#isSequenceNumber(recorded)) {
        this.#numbers.set(activity, recorded);
        continue;
      }
      while (reserved.has(candidate)) candidate += 1;
      reserved.add(candidate);
      this.#numbers.set(activity, candidate);
    }
  }

  /** The number the canvas shows; `undefined` for an activity it shows without one. */
  of(activity: JsonRecord): number | undefined {
    return this.#numbers.get(activity);
  }

  /** egon-core's `isSequenceNumber`. */
  static #isSequenceNumber(value: unknown): value is number {
    return (
      Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_SEQUENCE_NUMBER
    );
  }
}

/**
 * The activities of a story as sentences: each numbered activity in sequence order, with the
 * activities without a number that carry its work object on, as egon.io reads a story aloud
 * ("1. Moviegoer asks for Two seats at Cashier"). An activity no sentence takes up stands alone.
 */
class StorySentences {
  readonly #activities: readonly JsonRecord[];
  readonly #outline: StoryOutline;
  readonly #numbers: SequenceNumbers;
  /** The activities without a number, by the element they start at. */
  readonly #onwardFrom = new ElementsByKey();
  readonly #taken = new Set<JsonRecord>();

  constructor(activities: readonly JsonRecord[], outline: StoryOutline) {
    this.#activities = activities;
    this.#outline = outline;
    this.#numbers = new SequenceNumbers(activities, outline);
    for (const activity of activities) {
      if (this.#numbers.of(activity) === undefined)
        this.#onwardFrom.add(activity["source"], activity);
    }
  }

  lines(): string[] {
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
  #sentence(first: JsonRecord): string {
    const number = this.#numbers.of(first);
    const words = [this.#outline.nameOf(this.#outline.elementWithId(first["source"]))];
    const pending = [first];
    this.#taken.add(first);
    for (let activity = pending.pop(); activity !== undefined; activity = pending.pop()) {
      const target = this.#outline.elementWithId(activity["target"]);
      words.push(StoryOutline.oneLine(activity["name"]) || "→", this.#outline.nameOf(target));
      if (!StoryOutline.isOfType(target, WORK_OBJECT)) continue;
      const onward = this.#onwardFrom.take(target?.["id"]).filter((next) => !this.#taken.has(next));
      for (const next of onward) this.#taken.add(next);
      pending.push(...onward.reverse());
    }
    return `${number === undefined ? "" : `${number}. `}${words.join(" ")}`;
  }

  #startsAtWorkObject(activity: JsonRecord): boolean {
    return StoryOutline.isOfType(this.#outline.elementWithId(activity["source"]), WORK_OBJECT);
  }

  static #compareIds(left: JsonRecord, right: JsonRecord): number {
    const leftId = String(left["id"]);
    const rightId = String(right["id"]);
    if (leftId === rightId) return 0;
    return leftId < rightId ? -1 : 1;
  }
}
