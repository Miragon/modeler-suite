import type EventBus from "diagram-js/lib/core/EventBus";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type GraphicsFactory from "diagram-js/lib/core/GraphicsFactory";
import { isTtElement } from "../model/di-types.js";

/**
 * Redraws every label once the browser has loaded a font. The labels wrap by measured glyph widths,
 * and a host often loads Geist after the diagram is drawn: the first wrap then holds the widths of
 * a fallback font.
 */
export default class TtLabelFontRedraw {
  static $inject = ["eventBus", "elementRegistry", "graphicsFactory"];

  constructor(
    eventBus: EventBus,
    private readonly elementRegistry: ElementRegistry,
    private readonly graphicsFactory: GraphicsFactory,
  ) {
    const fonts = typeof document === "undefined" ? undefined : document.fonts;
    if (!fonts) return;
    const redraw = () => this.redrawLabelledElements();
    fonts.addEventListener("loadingdone", redraw);
    eventBus.on("diagram.destroy", () => fonts.removeEventListener("loadingdone", redraw));
  }

  private redrawLabelledElements(): void {
    for (const element of this.elementRegistry.filter(isTtElement)) {
      this.graphicsFactory.update("shape", element, this.elementRegistry.getGraphics(element));
    }
  }
}
