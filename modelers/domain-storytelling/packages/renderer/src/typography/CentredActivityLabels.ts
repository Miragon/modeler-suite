import type { Connection } from "diagram-js/lib/model/Types";
import type { Point } from "diagram-js/lib/util/Types";

/** egon-core's service `domainStoryRenderer`, as far as this wraps it. */
interface StoryRenderer {
  drawConnection(visuals: SVGElement, connection: Connection): SVGElement;
}

/** egon-core's estimate of a glyph's width, Arial's at 11px, whatever the label's font. */
const ESTIMATED_GLYPH_WIDTH = 5.1;
/** How far left of the centred estimate egon-core starts the label. */
const ESTIMATE_OFFSET = 6;
const LABEL_SELECTOR = ".djs-label";

/**
 * Centres the label of a horizontal activity on its line. egon-core starts it at half of an
 * estimated Arial width left of the middle, line breaks and all, so in another font, with a wide
 * or narrow word or with several lines it sits beside the middle (egon-core#501). Anchored at the
 * middle instead, it needs no width at all: neither the web font's, before it has loaded, nor the
 * font a reader of the exported SVG has. Goes once egon-core centres the label by its font.
 */
export default class CentredActivityLabels {
  static $inject = ["domainStoryRenderer"];

  constructor(storyRenderer: StoryRenderer) {
    const drawConnection = storyRenderer.drawConnection.bind(storyRenderer);
    storyRenderer.drawConnection = (visuals, connection) => {
      const line = drawConnection(visuals, connection);
      CentredActivityLabels.#centre(visuals, connection);
      return line;
    };
  }

  static #centre(visuals: SVGElement, connection: Connection): void {
    const label = visuals.querySelector(LABEL_SELECTOR);
    const firstLine = label?.querySelector("tspan");
    if (!label || !firstLine) return;
    const name = String((connection.businessObject as { name?: unknown }).name ?? "");
    const middle = CentredActivityLabels.#middleOf(
      connection.waypoints,
      Number(firstLine.getAttribute("x")) +
        (name.length * ESTIMATED_GLYPH_WIDTH) / 2 +
        ESTIMATE_OFFSET,
    );
    if (middle === undefined) return;
    label.setAttribute("text-anchor", "middle");
    for (const line of label.querySelectorAll("tspan")) line.setAttribute("x", String(middle));
  }

  /**
   * The middle of the horizontal segment egon-core centred the label on, or undefined for a label
   * it placed another way: beside a slanted segment it starts at a fixed distance.
   */
  static #middleOf(waypoints: readonly Point[], estimated: number): number | undefined {
    return waypoints
      .slice(1)
      .flatMap((end, index) => {
        const start = waypoints[index]!;
        return start.y === end.y ? [(start.x + end.x) / 2] : [];
      })
      .find((middle) => Math.abs(middle - estimated) < 0.01);
  }
}
