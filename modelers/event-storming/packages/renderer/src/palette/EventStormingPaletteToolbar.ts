import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Palette from "diagram-js/lib/features/palette/Palette";
import type { Injector } from "didi";
import { PaletteToolbar } from "@miragon/modeler-diagram-js";

/**
 * The board's palette as a toolbar for a host without the shell (guide §5.5): the lasso stays
 * active while the board is read-only; a creating entry pressed with Enter or Space places its
 * sticky in the free area (`EventStormingPaletteProvider`).
 */
export default class EventStormingPaletteToolbar extends PaletteToolbar {
  static $inject = ["eventBus", "palette", "canvas", "injector"];

  constructor(eventBus: EventBus, palette: Palette, canvas: Canvas, injector: Injector) {
    super(eventBus, palette, canvas, injector, {
      lock: "eventStormingReadOnly",
      activeWhileLocked: ["lasso-tool"],
    });
  }
}
