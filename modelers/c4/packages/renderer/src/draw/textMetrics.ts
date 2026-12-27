import { TextWidth } from "@miragon/modeler-diagram-js";
import { FONT } from "./styles.js";

/** A font of the canvas: the family is always Geist's stack (guide §4). */
export interface TextFont {
  readonly family: string;
  readonly size: number;
  readonly weight: number;
  readonly lineHeight: number;
}

/** The measures of text in one canvas font. */
export class TextMetrics {
  readonly #font: TextFont;

  constructor(font: TextFont) {
    this.#font = font;
  }

  static canvasFont(size: number, weight: number, lineHeight: number): TextFont {
    return { family: FONT.family, size, weight, lineHeight };
  }

  lineHeight(): number {
    return this.#font.size * this.#font.lineHeight;
  }

  /** The CSS `font` shorthand, for `measureText` and `document.fonts`. */
  cssFont(): string {
    return TextWidth.cssFont(this.#font);
  }

  /**
   * The advance width of `text` at zoom 1. A canvas measures it, not the SVG: Chromium lays SVG text
   * out at the scaled font size, so a width read from the drawing would change with the zoom. Without
   * a canvas (Node) a character estimate stands in, so DOM-free callers still get a layout.
   */
  textWidth(text: string): number {
    return measurement.width(text, this.#font);
  }

  /** Bumped when the web font arrived: every cached layout was measured in the fallback font. */
  static measurementGeneration(): number {
    return measurement.generation;
  }

  static resetTextMeasurement(): void {
    measurement.reset();
  }
}

/** The canvas the text is measured on, and how often the web font replaced the fallback. */
class TextMeasurement {
  readonly #width = new TextWidth();
  #generation = 0;

  width(text: string, font: TextFont): number {
    return this.#width.of(text, font);
  }

  get generation(): number {
    return this.#generation;
  }

  reset(): void {
    this.#generation += 1;
  }
}

const measurement = new TextMeasurement();
