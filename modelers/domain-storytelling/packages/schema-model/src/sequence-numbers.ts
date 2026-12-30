import type { JsonRecord } from "./story-content.js";
import { ACTOR, StoryElements } from "./story-elements.js";

/**
 * The sequence numbers the canvas shows for the activities the import keeps. egon-core's import
 * repairs them before it draws (`repairSequenceNumbers`, by `ActivitySequence.repairImport`), and
 * `egon-core/document` exports no reader of the result, so its rule stands here: only an activity
 * from an actor is numbered; its whole number from 1 to 9999 stays (duplicates included) and
 * reserves itself, and each other one from an actor takes the lowest number still free, in the
 * order of the document.
 */
export class SequenceNumbers {
  /** The highest sequence number egon-core's import keeps (`MAX_SEQUENCE_NUMBER`). */
  static readonly HIGHEST = 9999;

  readonly #numbers = new Map<JsonRecord, number>();

  constructor(activities: readonly JsonRecord[], elements: StoryElements) {
    const fromActors = activities.filter((activity) =>
      StoryElements.isOfType(elements.withId(activity["source"]), ACTOR),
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
      Number.isInteger(value) &&
      (value as number) >= 1 &&
      (value as number) <= SequenceNumbers.HIGHEST
    );
  }
}
