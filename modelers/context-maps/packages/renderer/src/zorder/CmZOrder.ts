import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import { isCmElement, isCmRelationship, type CmElement } from "../model/index.js";

export default class CmZOrder {
  static $inject = ["eventBus", "canvas", "elementRegistry"];

  private importing = false;

  constructor(
    eventBus: EventBus,
    private readonly canvas: Canvas,
    private readonly elementRegistry: ElementRegistry,
  ) {
    eventBus.on("import.render.start", () => {
      this.importing = true;
    });
    eventBus.on("import.render.done", () => {
      this.importing = false;
      this.reorder();
    });
    eventBus.on("commandStack.changed", () => {
      if (!this.importing) this.reorder();
    });
  }

  /** Relationships behind contexts, so the boxes cover the line's segment inside them. */
  reorder(): void {
    const ordered = (this.elementRegistry.getAll().filter(isCmElement) as CmElement[]).sort(
      (a, b) => CmZOrder.#tier(a) - CmZOrder.#tier(b),
    );
    for (const el of ordered) {
      const gfx = this.canvas.getGraphics(el) as SVGElement | undefined;
      const wrapper = gfx?.parentNode as (Node & ChildNode) | null;
      const layer = wrapper?.parentNode as (Node & { appendChild(n: Node): Node }) | null;
      if (wrapper && layer) layer.appendChild(wrapper);
    }
  }

  static #tier(el: CmElement): number {
    return isCmRelationship(el) ? 0 : 1;
  }
}
