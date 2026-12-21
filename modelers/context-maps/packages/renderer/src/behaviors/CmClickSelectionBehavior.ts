import type EventBus from "diagram-js/lib/core/EventBus";
import type Selection from "diagram-js/lib/features/selection/Selection";
import { hasPrimaryModifier } from "diagram-js/lib/util/Mouse";
import { isCmElement } from "../model/index.js";

/** Above SelectionBehavior's element.click listener (default priority 500). */
const BEFORE_SELECTION_BEHAVIOR = 2000;

/** A click on a selected element keeps it selected; diagram-js's own toggles it off. */
export default class CmClickSelectionBehavior {
  static $inject = ["eventBus", "selection"];

  constructor(eventBus: EventBus, selection: Selection) {
    eventBus.on(
      "element.click",
      BEFORE_SELECTION_BEHAVIOR,
      (event: { element?: unknown } & Parameters<typeof hasPrimaryModifier>[0]) => {
        const element = event.element;
        if (!isCmElement(element)) return;
        if (hasPrimaryModifier(event)) return;
        if (selection.isSelected(element)) return false;
      },
    );
  }
}
