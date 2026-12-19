import { EGN_VERSION } from "../egn.js";
import { ElementChecks, type ListedEntry } from "./elements.js";
import { JsonChecks, type Path, type Place } from "./findings.js";
import { NESTING_LIMIT, ValueNesting } from "./nesting.js";

/**
 * The document as egon-core's import reads it (`parseExportFile`): an EGN 4.0.0
 * `{ iconSet, domainStory }` object, egon.io's legacy `{ domain, dst }` object, whose levels 1.x
 * wrote as JSON text, or the oldest files' bare element array.
 */

const VERSION_PATTERN = /^(\d+)\.(\d+)\.(\d+)$/;

/** The scope's fields egon-core reads; it keeps any other key as it is. */
const SCOPE_FIELDS: readonly string[] = Object.freeze([
  "granularity",
  "pointInTime",
  "domainPurity",
]);

/** A story field the file states, and where. */
interface Stated {
  readonly value: unknown;
  readonly place: Place;
  readonly path: Path;
}

/** Every reason the import refuses a document, which is a valid JSON value, at its place. */
export class StoryChecks extends JsonChecks {
  constructor(private readonly place: Place) {
    super();
  }

  check(document: unknown): void {
    const { place } = this;
    if (Array.isArray(document)) {
      this.#bareListProblems(document, place);
      return;
    }
    if (!this.isRecord(document)) {
      place.documentError(
        "document-unreadable",
        "A domain story is a JSON object with a domainStory.",
      );
      return;
    }
    this.#iconSetProblems(document, place);
    if (!this.isPresent(document["domainStory"]) && !this.isPresent(document["dst"])) {
      place.documentError(
        "story-missing",
        "The file has no domainStory, so there is no story to draw.",
      );
      return;
    }
    this.#storyContentProblems(document, place);
  }

  /** A level written as JSON text lies at level 2, so what it holds counts from there. */
  static #nestsTooDeep(decoded: unknown, place: Place, key: string): boolean {
    if (!new ValueNesting(decoded, 2).exceedsLimit()) return false;
    place.error(
      "value-nesting-outside-limits",
      `A value in the ${key} text lies more than ${NESTING_LIMIT} levels deep, deeper than the editor reads.`,
      [key],
    );
    return true;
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

  #versionProblems(version: Stated | undefined): void {
    if (!version) return;
    const { value, place, path } = version;
    if (typeof value !== "string") {
      place.error("version-unreadable", 'The version must be a text, such as "4.0.0".', path);
    } else if (StoryChecks.#isUnknownVersion(value)) {
      place.warning(
        "version-unknown",
        `EGN ${value} is not a version this editor knows (it writes EGN ${EGN_VERSION}): saving may drop what that version adds.`,
        path,
      );
    }
  }

  /** A text field: a text, or `null`, which egon-core reads as no text. */
  #textProblems(
    stated: Stated | undefined,
    code: "title-unreadable" | "description-unreadable",
    message: string,
  ): void {
    if (stated && stated.value !== null && typeof stated.value !== "string") {
      stated.place.error(code, message, stated.path);
    }
  }

  /** The scope: absent or `null`, else an object whose known fields are texts or `null`. */
  #scopeProblems(story: Record<string, unknown>, place: Place): void {
    const scope = story["scope"];
    if (scope === undefined || scope === null) return;
    if (!this.isRecord(scope)) {
      place.error("scope-unreadable", "The scope is a JSON object.", ["scope"]);
      return;
    }
    for (const key of SCOPE_FIELDS) {
      const value = scope[key];
      if (value !== undefined && value !== null && typeof value !== "string") {
        place.error("scope-unreadable", `The scope's ${key} must be a text.`, ["scope", key]);
      }
    }
  }

  #iconDictionaryProblems(iconSet: Record<string, unknown>, place: Place, key: string): void {
    const dictionary = iconSet[key];
    if (!this.isRecord(dictionary)) {
      place.error("icon-set-unreadable", `The icon set's ${key} are a JSON object.`, [key]);
      return;
    }
    for (const [name, icon] of Object.entries(dictionary)) {
      if (typeof icon !== "string") {
        place.error(
          "icon-set-unreadable",
          `The icon ${JSON.stringify(name)} must be a text, its image.`,
          [key, name],
        );
      }
    }
  }

  /** `iconSet`, else the legacy `domain`, else the oldest `config`: the first one the file has. */
  #iconSetProblems(document: Record<string, unknown>, place: Place): void {
    const key = ["iconSet", "domain", "config"].find((name) => this.isPresent(document[name]));
    if (key === undefined) return;
    let iconSet = document[key];
    let iconSetPlace = place.child(key);
    if (typeof iconSet === "string") {
      const decoded = this.decodedJson(iconSet);
      if (!decoded) {
        place.error("icon-set-unreadable", `The ${key} text is no JSON.`, [key]);
        return;
      }
      if (StoryChecks.#nestsTooDeep(decoded.value, place, key)) return;
      iconSet = decoded.value;
      iconSetPlace = place.embedded(key);
    }
    if (!this.isRecord(iconSet)) {
      place.error("icon-set-unreadable", "The icon set is a JSON object.", [key]);
      return;
    }
    if (iconSet["name"] !== undefined && typeof iconSet["name"] !== "string") {
      iconSetPlace.error("icon-set-unreadable", "The icon set's name must be a text.", ["name"]);
    }
    this.#iconDictionaryProblems(iconSet, iconSetPlace, "actors");
    this.#iconDictionaryProblems(iconSet, iconSetPlace, "workObjects");
  }

  /** The EGN 4.0.0 `domainStory` object: its fields, then its elements. */
  #storyObjectProblems(story: Record<string, unknown>, place: Place): void {
    const stated = (key: string): Stated | undefined =>
      this.hasOwn(story, key) ? { value: story[key], place, path: [key] } : undefined;
    this.#versionProblems(stated("version"));
    this.#textProblems(stated("title"), "title-unreadable", "The title must be a text.");
    this.#textProblems(
      stated("description"),
      "description-unreadable",
      "The description must be a text.",
    );
    this.#scopeProblems(story, place);
    const elements = story["businessObjects"] as unknown[];
    const list = place.child("businessObjects");
    new ElementChecks(
      elements.map((value, index) => ({ value, place: list.child(index) })),
    ).check();
  }

  /**
   * A legacy element list: in a `dst` list every entry with a `type` is an element, and the
   * entries `{ info }` and `{ version }` state the description and the version; the last one counts.
   */
  #legacyListProblems(entries: unknown[], place: Place): void {
    const elements: ListedEntry[] = [];
    let description: Stated | undefined;
    let version: Stated | undefined;
    entries.forEach((entry, index) => {
      const entryPlace = place.child(index);
      if (this.hasOwn(entry, "type")) elements.push({ value: entry, place: entryPlace });
      if (this.hasOwn(entry, "info")) {
        description = {
          value: (entry as Record<string, unknown>)["info"],
          place: entryPlace,
          path: ["info"],
        };
      }
      if (this.hasOwn(entry, "version")) {
        version = {
          value: (entry as Record<string, unknown>)["version"],
          place: entryPlace,
          path: ["version"],
        };
      }
    });
    this.#versionProblems(version);
    this.#textProblems(
      description,
      "description-unreadable",
      "The info, the description, must be a text.",
    );
    new ElementChecks(elements).check();
  }

  /**
   * The oldest files are the element list itself: an entry with a `type` is an element, else one
   * with a `version` states the version, else one with an `info` the description.
   */
  #bareListProblems(entries: unknown[], place: Place): void {
    const elements: ListedEntry[] = [];
    let description: Stated | undefined;
    let version: Stated | undefined;
    entries.forEach((entry, index) => {
      if (!this.isRecord(entry)) return;
      const entryPlace = place.child(index);
      if (entry["type"]) elements.push({ value: entry, place: entryPlace });
      else if (entry["version"])
        version = { value: entry["version"], place: entryPlace, path: ["version"] };
      else if (entry["info"])
        description = { value: entry["info"], place: entryPlace, path: ["info"] };
    });
    this.#versionProblems(version);
    this.#textProblems(
      description,
      "description-unreadable",
      "The info, the description, must be a text.",
    );
    new ElementChecks(elements).check();
  }

  /** `domainStory`, else the legacy `dst`: an object with its element list, or a legacy list. */
  #storyContentProblems(document: Record<string, unknown>, place: Place): void {
    const key = this.isPresent(document["domainStory"]) ? "domainStory" : "dst";
    const content = document[key];
    if (this.isRecord(content) && Array.isArray(content["businessObjects"])) {
      this.#storyObjectProblems(content, place.child(key));
      return;
    }
    if (Array.isArray(content)) {
      this.#legacyListProblems(content, place.child(key));
      return;
    }
    if (typeof content === "string") {
      const decoded = this.decodedJson(content);
      if (decoded && StoryChecks.#nestsTooDeep(decoded.value, place, key)) return;
      if (decoded && Array.isArray(decoded.value)) {
        this.#legacyListProblems(decoded.value, place.embedded(key));
        return;
      }
      place.error(
        "story-unreadable",
        decoded
          ? `The ${key} text holds no list of elements.`
          : `The ${key} text is no JSON, so there is no story to draw.`,
        [key],
      );
      return;
    }
    if (this.isRecord(content)) {
      place.error(
        "elements-missing",
        `The ${key} has no businessObjects list, the elements of the story.`,
        [key],
      );
      return;
    }
    place.error(
      "story-unreadable",
      `The ${key} is neither a story object nor a list of elements.`,
      [key],
    );
  }
}
