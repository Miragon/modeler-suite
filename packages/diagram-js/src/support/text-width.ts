import { LazyCanvasContext } from "./lazy-canvas-context.js";

/** The average glyph advance as a share of the font size, for an environment without a canvas. */
const ESTIMATED_CHARACTER_WIDTH = 0.58;

/** A font text is measured in. */
export interface MeasuredFont {
  readonly family: string;
  readonly size: number;
  readonly weight: number | string;
}

/**
 * The advance width of a text at zoom 1, measured on a canvas of its own. A canvas measures it,
 * not the SVG: Chromium lays SVG text out at the scaled font size, so a width read from the
 * drawing would change with the zoom. Without a canvas (Node, jsdom) an estimate of 0.58 of the
 * font size per UTF-16 unit stands in, so DOM-free callers still get a layout.
 */
export class TextWidth {
  readonly #canvas = new LazyCanvasContext();

  /** The CSS `font` shorthand of a font, for `measureText` and `document.fonts`. */
  static cssFont(font: MeasuredFont): string {
    return `${font.weight} ${font.size}px ${font.family}`;
  }

  of(text: string, font: MeasuredFont): number {
    const context = this.#canvas.get();
    if (!context) return text.length * font.size * ESTIMATED_CHARACTER_WIDTH;
    context.font = TextWidth.cssFont(font);
    return context.measureText(text).width;
  }
}
