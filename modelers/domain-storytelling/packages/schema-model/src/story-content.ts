import type { StoryDocumentPath } from "egon-core/document";

export type JsonRecord = Readonly<Record<string, unknown>>;

/** A value the document states, and the path egon-core names its place by. */
export interface StatedValue {
  readonly value: unknown;
  readonly path: StoryDocumentPath;
}

export interface StatedElement extends StatedValue {
  readonly value: JsonRecord;
}

/**
 * What the import reads past, so the next save drops it: an entry of an older format's list that is
 * no element, a field of an entry that states the description or the version, a description a later
 * entry states again, and an older story or icon set beside a newer one.
 */
export type UnreadKind = "entry" | "field" | "description" | "story" | "icon-set";

export interface UnreadValue {
  readonly kind: UnreadKind;
  readonly path: StoryDocumentPath;
}

interface StoryFields {
  readonly title?: StatedValue | undefined;
  readonly description?: StatedValue | undefined;
  readonly version?: StatedValue | undefined;
  readonly scope?: StatedValue | undefined;
}

const JSON_TEXT = Object.freeze({ jsonText: true } as const);

/** Where a document holds its story and its icon set, the newest format first: the first counts. */
const STORY_KEYS = Object.freeze(["domainStory", "dst"] as const);
const ICON_SET_KEYS = Object.freeze(["iconSet", "domain", "config"] as const);

/**
 * What a domain story holds, read as egon-core's import reads it, from a JSON value the import
 * takes: an EGN 4.0.0 `{ iconSet, domainStory }` object, egon.io's legacy `{ domain, dst }` object
 * whose `dst` 1.x wrote as JSON text, or the oldest files' bare element list, each also written as
 * JSON text whose content is the document.
 */
export class StoryContent {
  readonly elements: readonly JsonRecord[];
  readonly statedElements: readonly StatedElement[];
  readonly unread: readonly UnreadValue[];
  readonly title: StatedValue | undefined;
  readonly description: StatedValue | undefined;
  readonly version: StatedValue | undefined;
  readonly scope: StatedValue | undefined;

  constructor(
    statedElements: readonly StatedElement[],
    fields: StoryFields,
    unread: readonly UnreadValue[],
  ) {
    this.statedElements = statedElements;
    this.elements = statedElements.map(({ value }) => value);
    this.unread = unread;
    this.title = fields.title;
    this.description = fields.description;
    this.version = fields.version;
    this.scope = fields.scope;
  }

  /**
   * The story in `document`; `undefined` for a value in none of the shapes egon.io wrote. A
   * document that is JSON text is read from its JSON, once, as egon-core's import reads it
   * (`prepareStoryDocument`), with the step into that text in every path.
   */
  static read(document: unknown): StoryContent | undefined {
    if (typeof document !== "string") return StoryContent.#readValue(document, []);
    return StoryContent.#readValue(StoryContent.decodedJson(document), [JSON_TEXT]);
  }

  /**
   * The steps of `path` inside the document: a leading step into JSON text enters a document
   * written as JSON text, whose content is the document's root.
   */
  static withinDocument(path: StoryDocumentPath): StoryDocumentPath {
    return typeof path[0] === "object" ? path.slice(1) : path;
  }

  static #readValue(document: unknown, root: StoryDocumentPath): StoryContent | undefined {
    if (Array.isArray(document)) return new LegacyEntries(document, root).bareList();
    if (!StoryContent.isRecord(document)) return undefined;
    const [key, ...olderStories] = StoryContent.#presentKeys(document, STORY_KEYS);
    if (key === undefined) return undefined;
    const olderIconSets = StoryContent.#presentKeys(document, ICON_SET_KEYS).slice(1);
    const unread = (kind: UnreadKind, names: readonly string[]): UnreadValue[] =>
      names
        .filter((name) => StoryContent.holdsSomething(document[name]))
        .map((name) => ({ kind, path: [...root, name] }));
    const older = [...unread("story", olderStories), ...unread("icon-set", olderIconSets)];
    return StoryContent.#readStory(document[key], [...root, key], older);
  }

  static #readStory(
    content: unknown,
    path: StoryDocumentPath,
    older: readonly UnreadValue[],
  ): StoryContent | undefined {
    if (StoryContent.isRecord(content) && Array.isArray(content["businessObjects"])) {
      return StoryContent.#storyObject(content, content["businessObjects"], path, older);
    }
    if (Array.isArray(content)) return new LegacyEntries(content, path).storyList(older);
    if (typeof content !== "string") return undefined;
    const decoded = StoryContent.decodedJson(content);
    return Array.isArray(decoded)
      ? new LegacyEntries(decoded, [...path, JSON_TEXT]).storyList(older)
      : undefined;
  }

  static isRecord(value: unknown): value is JsonRecord {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  /** JSON text a level of an old file holds, read; `undefined` when it is no JSON. */
  static decodedJson(text: string): unknown {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return undefined;
    }
  }

  /** Only `null` and `undefined` are absent, as egon-core reads a file: "", 0 and [] are there. */
  static #presentKeys(document: JsonRecord, keys: readonly string[]): string[] {
    return keys.filter((key) => document[key] !== undefined && document[key] !== null);
  }

  static hasOwn(value: unknown, key: string): value is JsonRecord {
    return StoryContent.isRecord(value) && Object.prototype.hasOwnProperty.call(value, key);
  }

  /** Whether losing a value loses anything: `null`, an empty text and a list of such do not. */
  static holdsSomething(value: unknown): boolean {
    if (value === null || value === undefined || value === "") return false;
    return (
      typeof value !== "object" ||
      Object.values(value).some((inner) => StoryContent.holdsSomething(inner))
    );
  }

  static #storyObject(
    story: JsonRecord,
    elements: readonly unknown[],
    path: StoryDocumentPath,
    unread: readonly UnreadValue[],
  ): StoryContent {
    const stated = (key: string): StatedValue | undefined =>
      StoryContent.hasOwn(story, key) ? { value: story[key], path: [...path, key] } : undefined;
    const statedElements = elements.flatMap((value, index) =>
      StoryContent.isRecord(value) ? [{ value, path: [...path, "businessObjects", index] }] : [],
    );
    return new StoryContent(
      statedElements,
      {
        title: stated("title"),
        description: stated("description"),
        version: stated("version"),
        scope: stated("scope"),
      },
      unread,
    );
  }
}

/** The element list of an older format, whose other entries state the description and version. */
class LegacyEntries {
  readonly #entries: readonly unknown[];
  readonly #path: StoryDocumentPath;
  readonly #elements: StatedElement[] = [];
  readonly #unread: UnreadValue[] = [];
  #description: StatedValue | undefined;
  /** Whether the description so far is a field of an element, which keeps it. */
  #descriptionIsKept = false;
  #version: StatedValue | undefined;

  constructor(entries: readonly unknown[], path: StoryDocumentPath) {
    this.#entries = entries;
    this.#path = path;
  }

  /**
   * A `dst` list: every entry with a `type` is an element, and the entries `{ info }` and
   * `{ version }` state the description and the version; the last one counts.
   */
  storyList(older: readonly UnreadValue[]): StoryContent {
    this.#entries.forEach((entry, index) => {
      const isElement = StoryContent.hasOwn(entry, "type");
      const read = ["info", "version"].filter((key) => StoryContent.hasOwn(entry, key));
      if (isElement) this.#addElement(entry, index);
      else this.#leaveOut(entry, index, read);
      if (StoryContent.hasOwn(entry, "info")) this.#describe(entry, index, isElement);
      if (StoryContent.hasOwn(entry, "version")) {
        this.#version = this.#stated(entry, index, "version");
      }
    });
    return this.#content(older);
  }

  /**
   * The oldest files are the element list itself: an entry with a `type` is an element, else one
   * with a `version` states the version, else one with an `info` the description.
   */
  bareList(): StoryContent {
    this.#entries.forEach((entry, index) => {
      const record = StoryContent.isRecord(entry) ? entry : undefined;
      if (record?.["type"]) this.#addElement(record, index);
      else if (record?.["version"]) {
        this.#leaveOut(record, index, ["version"]);
        this.#version = this.#stated(record, index, "version");
      } else if (record?.["info"]) {
        this.#leaveOut(record, index, ["info"]);
        this.#describe(record, index, false);
      } else this.#leaveOut(entry, index, []);
    });
    return this.#content([]);
  }

  #content(older: readonly UnreadValue[]): StoryContent {
    return new StoryContent(
      this.#elements,
      { description: this.#description, version: this.#version },
      [...older, ...this.#unread],
    );
  }

  #stated(entry: JsonRecord, index: number, key: string): StatedValue {
    return { value: entry[key], path: [...this.#path, index, key] };
  }

  #addElement(entry: JsonRecord, index: number): void {
    this.#elements.push({ value: entry, path: [...this.#path, index] });
  }

  /** The last description counts; an earlier one is lost, but for an element's own `info`. */
  #describe(entry: JsonRecord, index: number, isElement: boolean): void {
    const earlier = this.#description;
    const later = this.#stated(entry, index, "info");
    const isLost =
      earlier !== undefined &&
      !this.#descriptionIsKept &&
      earlier.value !== later.value &&
      StoryContent.holdsSomething(earlier.value);
    if (isLost) this.#unread.push({ kind: "description", path: earlier.path });
    this.#description = later;
    this.#descriptionIsKept = isElement;
  }

  /** An entry that is no element, of which the import reads only the fields `read`. */
  #leaveOut(entry: unknown, index: number, read: readonly string[]): void {
    const path = [...this.#path, index];
    if (!StoryContent.isRecord(entry) || read.length === 0) {
      if (StoryContent.holdsSomething(entry)) this.#unread.push({ kind: "entry", path });
      return;
    }
    for (const [key, value] of Object.entries(entry)) {
      if (read.includes(key) || !StoryContent.holdsSomething(value)) continue;
      this.#unread.push({ kind: "field", path: [...path, key] });
    }
  }
}
