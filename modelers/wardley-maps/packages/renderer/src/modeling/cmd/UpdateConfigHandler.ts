import type CommandHandler from "diagram-js/lib/command/CommandHandler";
import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { ElementLike } from "diagram-js/lib/core/Types";
import type { EvolutionGrid } from "../../draw/index.js";
import { MapRoot, type MapConfigUpdate } from "../MapRoot.js";

export interface UpdateConfigContext {
  properties: MapConfigUpdate;
  /** set internally by the handler (for revert). */
  oldProperties?: MapConfigUpdate;
}

/**
 * Undoable change of map config fields (title, evolution labels, …). Only the given fields are
 * swapped, so it composes with any other config change in the undo history.
 */
export default class UpdateConfigHandler implements CommandHandler {
  static $inject = ["canvas", "evolutionGrid", "eventBus"];

  constructor(
    private readonly canvas: Canvas,
    private readonly grid: EvolutionGrid,
    private readonly eventBus: EventBus,
  ) {}

  execute(context: UpdateConfigContext): ElementLike[] {
    context.oldProperties = this.apply(context.properties);
    return [];
  }

  revert(context: UpdateConfigContext): ElementLike[] {
    if (context.oldProperties) this.apply(context.oldProperties);
    return [];
  }

  private apply(properties: MapConfigUpdate): MapConfigUpdate {
    return new MapRoot(this.canvas).updateConfig(properties, this.grid, this.eventBus);
  }
}
