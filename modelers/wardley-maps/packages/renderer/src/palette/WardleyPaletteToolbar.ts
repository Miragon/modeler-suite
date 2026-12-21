import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Palette from "diagram-js/lib/features/palette/Palette";
import type { Injector } from "didi";
import { PaletteToolbar } from "@miragon/modeler-diagram-js";

/**
 * The map's palette as a toolbar for a host without the shell (guide §5.5): the lasso stays active
 * while the map is read-only; a creating entry pressed with Enter or Space places its element in
 * the free area (`WardleyPaletteProvider`). The palette carries `wardley-palette`, which scopes the
 * toolbar's look in `wardley.css` to this palette, not every diagram-js palette on the page.
 */
export default class WardleyPaletteToolbar extends PaletteToolbar {
  static $inject = ["eventBus", "palette", "canvas", "injector"];

  constructor(eventBus: EventBus, palette: Palette, canvas: Canvas, injector: Injector) {
    super(eventBus, palette, canvas, injector, {
      lock: "wardleyReadOnly",
      activeWhileLocked: ["lasso-tool"],
    });
    if (injector.get("modelerShell", false)) return;
    eventBus.on("palette.create", (event: { container: HTMLElement }) =>
      event.container.classList.add("wardley-palette"),
    );
  }
}
