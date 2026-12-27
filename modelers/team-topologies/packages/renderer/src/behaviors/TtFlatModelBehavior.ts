/**
 * Shapes overlap but never nest: diagram-js would parent an interaction dropped over a team to it,
 * so every created shape goes onto the root (TtRules prevents it on a move).
 */

import CommandInterceptor from "diagram-js/lib/command/CommandInterceptor";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Canvas from "diagram-js/lib/core/Canvas";

export default class TtFlatModelBehavior extends CommandInterceptor {
  static override $inject = ["eventBus", "canvas"];

  constructor(eventBus: EventBus, canvas: Canvas) {
    super(eventBus);

    this.preExecute(
      ["shape.create", "elements.create"],
      (context: { parent?: unknown }) => {
        context.parent = canvas.getRootElement();
      },
      true,
    );
  }
}
