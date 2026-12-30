import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import type {
  ContextPadEntries,
  ContextPadEntriesCallback,
} from "diagram-js/lib/features/context-pad/ContextPadProvider";

/** After egon-core's provider (diagram-js's default 1000), so its entries are there to rename. */
const AFTER_EGON_CORE = 500;

/** The suite deletes, where egon-core removes. A group's entry also says what stays. */
const TITLES: Readonly<Record<string, string>> = {
  delete: "Delete",
  deleteGroup: "Delete group, keep members",
};

/** Names the entries of egon-core's context pad as the other modelers do; what they do stays. */
export default class StoryContextPadWording {
  static $inject = ["contextPad"];

  constructor(contextPad: ContextPad) {
    contextPad.registerProvider(AFTER_EGON_CORE, this);
  }

  getContextPadEntries(): ContextPadEntriesCallback {
    return StoryContextPadWording.#renamed;
  }

  getMultiElementContextPadEntries(): ContextPadEntriesCallback {
    return StoryContextPadWording.#renamed;
  }

  static #renamed(this: void, entries: ContextPadEntries): ContextPadEntries {
    return Object.fromEntries(
      Object.entries(entries).map(([id, entry]) => [
        id,
        TITLES[id] === undefined ? entry : { ...entry, title: TITLES[id] },
      ]),
    );
  }
}
