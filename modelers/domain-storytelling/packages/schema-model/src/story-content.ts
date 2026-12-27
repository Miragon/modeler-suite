import type { StoryDocumentPath } from "egon-core/document";

export type JsonRecord = Readonly<Record<string, unknown>>;

/** A value the document states, and the path egon-core names its place by. */
export interface StatedValue {
  readonly value: unknown;
  readonly path: StoryDocumentPath;
}

interface StoryFields {
  readonly title?: StatedValue;
  readonly description?: StatedValue;
  readonly version?: StatedValue;
  readonly scope?: StatedValue;
}

const JSON_TEXT = Object.freeze({ jsonText: true } as const);

/**
 * What a domain story holds, read as egon-core's import reads it, from a JSON value the import
 * takes: an EGN 4.0.0 `{ iconSet, domainStory }` object, egon.io's legacy `{ domain, dst }` object
 * whose `dst` 1.x wrote as JSON text, or the oldest files' bare element list, each also written as
 * JSON text whose content is the document.
 */
export class StoryContent {
  readonly elements: readonly JsonRecord[];
  readonly title: StatedValue | undefined;
  readonly description: StatedValue | undefined;
  readonly version: StatedValue | undefined;
  readonly scope: StatedValue | undefined;

  private constructor(elements: readonly JsonRecord[], fields: StoryFields) {
    this.elements = elements;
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
    if (Array.isArray(document)) return StoryContent.#bareList(document, root);
    if (!StoryContent.isRecord(document)) return undefined;
    const key = ["domainStory", "dst"].find((name) => StoryContent.#isPresent(document[name]));
    if (key === undefined) return undefined;
    const content = document[key];
    const path = [...root, key];
    if (StoryContent.isRecord(content) && Array.isArray(content["businessObjects"])) {
      return StoryContent.#storyObject(content, content["businessObjects"], path);
    }
    if (Array.isArray(content)) return StoryContent.#legacyList(content, path);
    if (typeof content !== "string") return undefined;
    const decoded = StoryContent.decodedJson(content);
    return Array.isArray(decoded)
      ? StoryContent.#legacyList(decoded, [...path, JSON_TEXT])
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
  static #isPresent(value: unknown): boolean {
    return value !== undefined && value !== null;
  }

  static #hasOwn(value: unknown, key: string): value is JsonRecord {
    return StoryContent.isRecord(value) && Object.prototype.hasOwnProperty.call(value, key);
  }

  static #storyObject(
    story: JsonRecord,
    elements: readonly unknown[],
    path: StoryDocumentPath,
  ): StoryContent {
    const stated = (key: string): StatedValue | undefined =>
      StoryContent.#hasOwn(story, key) ? { value: story[key], path: [...path, key] } : undefined;
    return new StoryContent(elements.filter(StoryContent.isRecord), {
      ...StoryContent.#defined("title", stated("title")),
      ...StoryContent.#defined("description", stated("description")),
      ...StoryContent.#defined("version", stated("version")),
      ...StoryContent.#defined("scope", stated("scope")),
    });
  }

  /**
   * A legacy `dst` list: every entry with a `type` is an element, and the entries `{ info }` and
   * `{ version }` state the description and the version; the last one counts.
   */
  static #legacyList(entries: readonly unknown[], path: StoryDocumentPath): StoryContent {
    const elements: JsonRecord[] = [];
    let description: StatedValue | undefined;
    let version: StatedValue | undefined;
    entries.forEach((entry, index) => {
      if (StoryContent.#hasOwn(entry, "type")) elements.push(entry);
      if (StoryContent.#hasOwn(entry, "info")) {
        description = { value: entry["info"], path: [...path, index, "info"] };
      }
      if (StoryContent.#hasOwn(entry, "version")) {
        version = { value: entry["version"], path: [...path, index, "version"] };
      }
    });
    return new StoryContent(elements, {
      ...StoryContent.#defined("description", description),
      ...StoryContent.#defined("version", version),
    });
  }

  /**
   * The oldest files are the element list itself: an entry with a `type` is an element, else one
   * with a `version` states the version, else one with an `info` the description.
   */
  static #bareList(entries: readonly unknown[], root: StoryDocumentPath): StoryContent {
    const elements: JsonRecord[] = [];
    let description: StatedValue | undefined;
    let version: StatedValue | undefined;
    entries.forEach((entry, index) => {
      if (!StoryContent.isRecord(entry)) return;
      if (entry["type"]) elements.push(entry);
      else if (entry["version"]) {
        version = { value: entry["version"], path: [...root, index, "version"] };
      } else if (entry["info"]) {
        description = { value: entry["info"], path: [...root, index, "info"] };
      }
    });
    return new StoryContent(elements, {
      ...StoryContent.#defined("description", description),
      ...StoryContent.#defined("version", version),
    });
  }

  static #defined<Key extends keyof StoryFields>(
    key: Key,
    value: StatedValue | undefined,
  ): Partial<Record<Key, StatedValue>> {
    return value === undefined ? {} : ({ [key]: value } as Partial<Record<Key, StatedValue>>);
  }
}
