import { TextMetrics, type TextFont } from "./textMetrics.js";

const ELLIPSIS = "…";

/** An explicit line break of a description: a line feed, or the DSL's escaped `\n`. */
const LINE_BREAK = /\r\n|\r|\n|\\n/;

export interface FittedLines {
  readonly lines: readonly string[];
  /** Text was dropped: the last kept line ends in an ellipsis. */
  readonly truncated: boolean;
}

/** Text wrapped and fitted into lines of one font. */
export class TextWrap {
  readonly #metrics: TextMetrics;

  constructor(font: TextFont) {
    this.#metrics = new TextMetrics(font);
  }

  /** The longest start of `line` that fits `maxWidth` with an ellipsis after it. */
  #ellipsize(line: string, maxWidth: number): string {
    let kept = line.trimEnd();
    if (this.#metrics.textWidth(`${kept}${ELLIPSIS}`) <= maxWidth) return `${kept}${ELLIPSIS}`;
    let low = 0;
    let high = kept.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (this.#metrics.textWidth(`${kept.slice(0, middle).trimEnd()}${ELLIPSIS}`) <= maxWidth)
        low = middle;
      else high = middle - 1;
    }
    kept = kept.slice(0, low).trimEnd();
    return `${kept}${ELLIPSIS}`;
  }

  /**
   * Greedy word wrap inside each explicit line; a word longer than the line breaks by binary search,
   * so no line is wider than `maxWidth`.
   */
  wrapText(text: string, maxWidth: number): string[] {
    const paragraphs = text.split(LINE_BREAK);
    while (paragraphs.length > 0 && paragraphs.at(-1)?.trim() === "") paragraphs.pop();
    // A trailing line break shows nothing, so it must neither take a line of the box (the stack
    // would sit off centre) nor make the last line that shows end in an ellipsis.
    return paragraphs.flatMap((paragraph) => {
      const lines = this.#wrapParagraph(paragraph, maxWidth);
      return lines.length > 0 ? lines : [""];
    });
  }

  #wrapParagraph(text: string, maxWidth: number): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    const fits = (candidate: string) => this.#metrics.textWidth(candidate) <= maxWidth;
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (fits(candidate)) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      let rest = word;
      while (rest.length > 1 && !fits(rest)) {
        let low = 1;
        let high = rest.length - 1;
        while (low < high) {
          const middle = Math.ceil((low + high) / 2);
          if (fits(rest.slice(0, middle))) low = middle;
          else high = middle - 1;
        }
        lines.push(rest.slice(0, low));
        rest = rest.slice(low);
      }
      current = rest;
    }
    if (current) lines.push(current);
    return lines;
  }

  /** At most `maxLines` wrapped lines; the last kept one is ellipsised when text was dropped. */
  fitLines(text: string, maxWidth: number, maxLines: number): FittedLines {
    const lines = this.wrapText(text, maxWidth);
    if (lines.length <= maxLines) return { lines, truncated: false };
    if (maxLines <= 0) return { lines: [], truncated: true };
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = this.#ellipsize(kept[maxLines - 1] ?? "", maxWidth);
    return { lines: kept, truncated: true };
  }

  /**
   * The same lines as `fitted` holds, of as even a width as the wrap allows: the narrowest width
   * that still wraps `text` into that many lines. A cut text and a single line stay as they are.
   */
  balanced(fitted: FittedLines, text: string, maxWidth: number): FittedLines {
    const count = fitted.lines.length;
    if (fitted.truncated || count < 2) return fitted;
    let narrow = 0;
    let wide = maxWidth;
    // Half a pixel: no drawn line moves by more, and the search stays short.
    while (wide - narrow > 0.5) {
      const middle = (narrow + wide) / 2;
      if (this.wrapText(text, middle).length <= count) wide = middle;
      else narrow = middle;
    }
    const lines = this.wrapText(text, wide);
    return lines.length === count ? { lines, truncated: false } : fitted;
  }

  /** One line: line breaks become spaces, and what does not fit ends in an ellipsis. */
  singleLine(text: string, maxWidth: number): FittedLines {
    const flat = text.split(LINE_BREAK).join(" ").replace(/\s+/g, " ").trim();
    if (flat === "") return { lines: [], truncated: false };
    if (this.#metrics.textWidth(flat) <= maxWidth) return { lines: [flat], truncated: false };
    return { lines: [this.#ellipsize(flat, maxWidth)], truncated: true };
  }

  /** Text without its line breaks, as Structurizr draws a name. */
  static withoutLineBreaks(text: string): string {
    return text.split(LINE_BREAK).join(" ").replace(/\s+/g, " ").trim();
  }
}
