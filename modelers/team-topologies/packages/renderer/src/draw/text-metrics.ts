import { LazyCanvasContext } from "@miragon/modeler-diagram-js";
import { FONT } from "./styles.js";

/** The average glyph advance as a share of the font size, for an environment without a canvas. */
const ESTIMATED_CHARACTER_WIDTH = 0.58;

export interface TextStyle {
  fontSize: number;
  fontWeight: string;
  letterSpacingEm?: number;
}

const measuringCanvas = new LazyCanvasContext();

/** Text in one style, measured as the canvas draws it. */
export class TextMetrics {
  constructor(private readonly style: TextStyle) {}

  /**
   * The advance width of `text` at zoom 1. A canvas measures it, not the SVG: Chromium lays SVG text
   * out at the scaled font size, so a width read from the drawing would change with the zoom.
   */
  width(text: string): number {
    const style = this.style;
    const measureContext = measuringCanvas.get();
    const characterCount = Array.from(text).length;
    const letterSpacing = (style.letterSpacingEm ?? 0) * style.fontSize * characterCount;
    if (!measureContext) {
      return characterCount * style.fontSize * ESTIMATED_CHARACTER_WIDTH + letterSpacing;
    }
    measureContext.font = `${style.fontWeight} ${style.fontSize}px ${FONT.family}`;
    return measureContext.measureText(text).width + letterSpacing;
  }
}
