import RuleProvider from "diagram-js/lib/features/rules/RuleProvider";
import type EventBus from "diagram-js/lib/core/EventBus";
import {
  isAttachableSticky,
  isHostSticky,
  isSticky,
  type EventStormingShape,
  NOTE_SHAPES,
} from "../model/index.js";
import { NOTE_MIN_RESIZE } from "../draw/index.js";

/**
 * The edits allowed. Arrows connect the sticky kinds; notes and drawings are annotations, never an
 * arrow's end. A `connection.create` that passes returns the connection's attributes.
 */
export default class EventStormingRules extends RuleProvider {
  static override $inject = ["eventBus"];

  constructor(eventBus: EventBus) {
    super(eventBus);
  }

  override init(): void {
    this.addRule("connection.start", (context: { source?: unknown }) => isSticky(context.source));

    this.addRule("connection.create", (context: { source?: unknown; target?: unknown }) => {
      const { source, target } = context;
      if (!isSticky(source) || !isSticky(target)) return false;
      if (source === target) return false;
      // A second arrow in the same direction means nothing and reads the same in the DSL.
      if (EventStormingRules.alreadyConnected(source, target)) return false;
      return { eventStormingType: "arrow" };
    });

    // A move never nests (the ordering provider moves the parent to the root), but for `attach`.
    this.addRule(
      ["shape.move", "elements.move"],
      (context: { shapes?: unknown[]; shape?: unknown; target?: unknown }) => {
        const shapes = context.shapes ?? (context.shape ? [context.shape] : []);
        return EventStormingRules.canAttach(shapes, context.target) || true;
      },
    );
    this.addRule("shape.create", () => true);
    // Group create (paste preview): diagram-js Create checks this rule for element arrays.
    this.addRule("elements.create", () => true);
    // Only notes resize: stickies have fixed sizes, drawings their point handles. The minimum also
    // holds for a resize from code.
    this.addRule(
      "shape.resize",
      (context: { shape?: unknown; newBounds?: { width: number; height: number } }) => {
        if (!NOTE_SHAPES.is(context.shape)) return false;
        const { newBounds } = context;
        if (!newBounds) return true;
        return (
          newBounds.width >= NOTE_MIN_RESIZE.width && newBounds.height >= NOTE_MIN_RESIZE.height
        );
      },
    );
  }

  /** An arrow in the same direction; the reverse one is a line of its own and stays drawable. */
  private static alreadyConnected(source: EventStormingShape, target: EventStormingShape): boolean {
    return (source.outgoing ?? []).some((c) => c.target === (target as unknown));
  }

  /**
   * One actor, hotspot or note over a host sticky gets diagram-js's `attach`: the drop sets `host`,
   * the parent stays the root. Hosts and attachers are disjoint, so no chain forms.
   */
  private static canAttach(shapes: readonly unknown[], target: unknown): "attach" | false {
    if (shapes.length !== 1) return false;
    if (!isAttachableSticky(shapes[0])) return false;
    if (!isHostSticky(target)) return false;
    return "attach";
  }
}
