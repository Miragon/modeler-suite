import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Palette from "diagram-js/lib/features/palette/Palette";
import type { Injector } from "didi";
import { PaletteToolbar } from "@miragon/modeler-diagram-js";
import { ENTRIES_ACTIVE_WHILE_LOCKED } from "./VcPaletteProvider.js";

/** The palette as a toolbar for a host without the shell (guide §5.5). */
export default class VcPaletteToolbar extends PaletteToolbar {
  static $inject = ["eventBus", "palette", "canvas", "injector"];

  constructor(eventBus: EventBus, palette: Palette, canvas: Canvas, injector: Injector) {
    super(eventBus, palette, canvas, injector, {
      lock: "vcReadOnly",
      activeWhileLocked: [...ENTRIES_ACTIVE_WHILE_LOCKED],
    });
  }
}
