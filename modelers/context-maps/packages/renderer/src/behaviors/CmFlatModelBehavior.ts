import CommandInterceptor from "diagram-js/lib/command/CommandInterceptor";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Canvas from "diagram-js/lib/core/Canvas";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Connection, Shape } from "diagram-js/lib/model/Types";

interface MovedContext {
  shape?: Shape;
  shapes?: Shape[];
}

/**
 * Keeps the model flat (a created shape goes on the root, not into the context it is dropped on)
 * and re-crops a moved context's relationships to its borders.
 */
export default class CmFlatModelBehavior extends CommandInterceptor {
  static override $inject = ["eventBus", "canvas", "modeling"];

  constructor(eventBus: EventBus, canvas: Canvas, modeling: Modeling) {
    super(eventBus);

    this.preExecute(
      ["shape.create", "elements.create"],
      (context: { parent?: unknown }) => {
        context.parent = canvas.getRootElement();
      },
      true,
    );

    // MoveHelper translates a connection whose two ends moved afterwards; re-cropping it too would
    // apply the delta twice.
    let multiMove: Set<string> | null = null;
    this.preExecute(
      "elements.move",
      (context: MovedContext) => {
        multiMove = new Set((context.shapes ?? []).map((shape) => shape.id));
      },
      true,
    );
    this.postExecuted(
      "elements.move",
      () => {
        multiMove = null;
      },
      true,
    );

    const relayout = (context: MovedContext): void => {
      const shapes = context.shapes ?? (context.shape ? [context.shape] : []);
      const seen = new Set<string>();
      for (const shape of shapes) {
        const attached: Connection[] = [
          ...((shape.incoming as Connection[]) ?? []),
          ...((shape.outgoing as Connection[]) ?? []),
        ];
        for (const connection of attached) {
          if (seen.has(connection.id)) continue;
          seen.add(connection.id);
          const sourceId = connection.source?.id;
          const targetId = connection.target?.id;
          if (sourceId && targetId && multiMove?.has(sourceId) && multiMove.has(targetId)) {
            continue;
          }
          modeling.layoutConnection(connection);
        }
      }
    };

    this.postExecute(["shape.move", "shape.resize"], relayout, true);
  }
}
