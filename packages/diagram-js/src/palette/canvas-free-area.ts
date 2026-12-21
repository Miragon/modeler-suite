import type { DiagramPoint, FreeArea, FreeAreaInsets } from "@miragon/modeler-api";
import type Canvas from "diagram-js/lib/core/Canvas.js";

const NO_INSETS: FreeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * What the host's chrome leaves free of the canvas (the contract's `freeArea`): where a palette
 * entry pressed with Enter or Space places its element, and what a fit fills.
 */
export class CanvasFreeArea {
  readonly #given: FreeArea | undefined;
  readonly #ownInsets: FreeAreaInsets;

  /**
   * `ownInsets` are the margins the renderer's own palette needs without a host's chrome: they
   * hold when the host gives no free area, or one only by its centre.
   */
  constructor(given: FreeArea | undefined, ownInsets: FreeAreaInsets = NO_INSETS) {
    this.#given = given;
    this.#ownInsets = ownInsets;
  }

  /** The margins in screen px that the chrome covers right now. */
  insets(): FreeAreaInsets {
    return this.#given?.insets?.() ?? this.#ownInsets;
  }

  /** The centre of what the chrome leaves free, in diagram coordinates. */
  centre(canvas: Pick<Canvas, "viewbox">): DiagramPoint {
    const given = this.#given?.center?.();
    if (given) return { x: given.x, y: given.y };
    const viewbox = canvas.viewbox();
    const insets = this.insets();
    const freeWidth = Math.max(0, viewbox.outer.width - insets.left - insets.right);
    const freeHeight = Math.max(0, viewbox.outer.height - insets.top - insets.bottom);
    return {
      x: viewbox.x + (insets.left + freeWidth / 2) / viewbox.scale,
      y: viewbox.y + (insets.top + freeHeight / 2) / viewbox.scale,
    };
  }
}
