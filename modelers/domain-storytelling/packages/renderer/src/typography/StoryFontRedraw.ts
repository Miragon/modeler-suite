import type EventBus from "diagram-js/lib/core/EventBus";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type GraphicsFactory from "diagram-js/lib/core/GraphicsFactory";
import type { ElementLike } from "diagram-js/lib/model/Types";

/**
 * Draws the story again once the browser has loaded a font. egon-core wraps a label by its
 * measured width, and a host often loads Geist after the first drawing, or a subset only when a
 * label needs its characters: the first wrap then holds the widths of a fallback font.
 */
export default class StoryFontRedraw {
  static $inject = ["eventBus", "elementRegistry", "graphicsFactory"];

  constructor(
    eventBus: EventBus,
    private readonly elementRegistry: ElementRegistry,
    private readonly graphicsFactory: GraphicsFactory,
  ) {
    const redraw = () => this.redraw();
    document.fonts.addEventListener("loadingdone", redraw);
    eventBus.on("diagram.destroy", () => document.fonts.removeEventListener("loadingdone", redraw));
  }

  // The shapes first: an activity starts clear of its source's drawn label.
  private redraw(): void {
    const drawn = this.elementRegistry.filter((element) => Boolean(element["parent"]));
    const activities = drawn.filter(StoryFontRedraw.#isConnection);
    for (const shape of drawn.filter((element) => !StoryFontRedraw.#isConnection(element)))
      this.graphicsFactory.update("shape", shape, this.elementRegistry.getGraphics(shape));
    for (const activity of activities)
      this.graphicsFactory.update(
        "connection",
        activity,
        this.elementRegistry.getGraphics(activity),
      );
  }

  static #isConnection(element: ElementLike): boolean {
    return "waypoints" in element;
  }
}
