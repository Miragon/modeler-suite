import { TextWidth } from "@miragon/modeler-diagram-js";
import { FONT } from "./styles.js";

/** Measures text at zoom 1, so the drawn wrap matches the direct-editing box's. */
class TextMetrics {
  readonly #textWidth = new TextWidth();

  /** A canvas measures, not the SVG: Chromium lays SVG text out at the scaled font size. */
  width(text: string, fontSize: number, fontWeight: string): number {
    return this.#textWidth.of(text, { family: FONT.family, size: fontSize, weight: fontWeight });
  }
}

/** One measuring context for the whole canvas, as every text shares its font. */
export const CANVAS_TEXT = new TextMetrics();
