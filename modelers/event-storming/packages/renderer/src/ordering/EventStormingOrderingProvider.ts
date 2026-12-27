import OrderingProvider from "diagram-js/lib/features/ordering/OrderingProvider";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { ElementLike, ShapeLike } from "diagram-js/lib/model/Types";
import { isEventStormingConnection, DRAWING_SHAPES } from "../model/index.js";

/**
 * Keeps the z-order of created and moved elements as the import sets it: drawings at the back,
 * arrows in the middle, stickies and notes on top.
 */
export default class EventStormingOrderingProvider extends OrderingProvider {
  static override $inject = ["eventBus"];

  constructor(eventBus: EventBus) {
    super(eventBus);
  }

  override getOrdering(
    element: ElementLike,
    newParent: ShapeLike,
  ): { parent: ShapeLike; index?: number } {
    // The board is flat: a drop over another element would otherwise nest the dropped one in it.
    while (newParent.parent) newParent = newParent.parent as ShapeLike;
    const siblings = (newParent.children ?? []) as ElementLike[];
    if (isEventStormingConnection(element)) {
      // Behind the stickies: after all drawings and existing connections.
      const index = siblings.filter(
        (c) => c !== element && (DRAWING_SHAPES.is(c) || isEventStormingConnection(c)),
      ).length;
      return { parent: newParent, index };
    }
    if (DRAWING_SHAPES.is(element)) {
      // All the way to the back (after the other drawings).
      const index = siblings.filter((c) => c !== element && DRAWING_SHAPES.is(c)).length;
      return { parent: newParent, index };
    }
    // Stickies/notes: on top (append).
    return { parent: newParent };
  }
}
