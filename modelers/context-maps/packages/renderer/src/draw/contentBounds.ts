import type { ElementBounds } from "@miragon/modeler-api";
import { ContextLayout } from "./contextLayout.js";
import { isCmContext, isCmRelationship } from "../model/index.js";

/**
 * The box around what the canvas draws of a map.
 */
export class ContentBounds {
  #left = Infinity;
  #top = Infinity;
  #right = -Infinity;
  #bottom = -Infinity;

  private constructor() {}

  /**
   * The tight box around what the canvas draws of the map, in diagram coordinates, without a margin:
   * every context's box with the type's name and the team row where they run past its sides, and
   * every relationship's waypoints. The markers and role chips on a relationship sit between the
   * contexts it connects. `undefined` while there is nothing to draw.
   *
   * Read from the model, never from the SVG: Chromium measures SVG text at the scaled font size, so a
   * measured box would change with the zoom.
   */
  static of(elements: Iterable<unknown>): ElementBounds | undefined {
    const bounds = new ContentBounds();
    for (const element of elements) {
      if (isCmContext(element)) {
        const span = new ContextLayout(element).drawnSpan();
        bounds.#include(span.left, element.y, span.right - span.left, element.height);
      } else if (isCmRelationship(element)) {
        for (const point of element.waypoints ?? []) bounds.#include(point.x, point.y, 0, 0);
      }
    }
    return bounds.#box();
  }

  #include(x: number, y: number, width: number, height: number): void {
    if (![x, y, width, height].every(Number.isFinite)) return;
    this.#left = Math.min(this.#left, x);
    this.#top = Math.min(this.#top, y);
    this.#right = Math.max(this.#right, x + width);
    this.#bottom = Math.max(this.#bottom, y + height);
  }

  #box(): ElementBounds | undefined {
    if (this.#left > this.#right || this.#top > this.#bottom) return undefined;
    return {
      x: this.#left,
      y: this.#top,
      width: this.#right - this.#left,
      height: this.#bottom - this.#top,
    };
  }
}
