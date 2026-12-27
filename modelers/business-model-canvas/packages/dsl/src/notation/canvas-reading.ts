import { ModelOutline, type Finding } from "@miragon/modeler-api";
import {
  BLOCK_IDS,
  BLOCK_TITLES,
  BusinessModelCanvas,
} from "@miragon/business-model-canvas-schema-model";
import { describeDiagnostic, parseText, type ParseResult } from "../parse.js";

/** Where an offset of a text is: its line and column, both counted from 1. */
class TextPositions {
  readonly #lineStarts: readonly number[];

  constructor(text: string) {
    const starts = [0];
    for (const match of text.matchAll(/\r\n|\n|\r/g)) starts.push(match.index + match[0].length);
    this.#lineStarts = starts;
  }

  at(offset: number): { readonly line: number; readonly column: number } {
    let low = 0;
    let high = this.#lineStarts.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (this.#lineStarts[middle]! <= offset) low = middle;
      else high = middle - 1;
    }
    return { line: low + 1, column: offset - this.#lineStarts[low]! + 1 };
  }
}

/**
 * A canvas's `.bmc` text, read once: its findings and its outline.
 */
export class CanvasReading {
  readonly #text: string;
  readonly #parsed: ParseResult;

  constructor(text: string) {
    this.#text = text;
    this.#parsed = parseText(text);
  }

  /**
   * Errors and warnings alike: a warning marks what the canvas does not show or the next save
   * drops, which an agent would otherwise lose without a word.
   */
  findings(): Finding[] {
    const positions = new TextPositions(this.#text);
    return this.#parsed.diagnostics.map((diagnostic) => {
      const [start, end] = diagnostic.range.map((offset) => Math.min(offset, this.#text.length));
      const from = positions.at(start!);
      const to = positions.at(end!);
      return {
        code: diagnostic.code,
        severity: diagnostic.severity,
        line: from.line,
        column: from.column,
        endLine: to.line,
        endColumn: to.column,
        message: describeDiagnostic(diagnostic),
      };
    });
  }

  outline(): ModelOutline {
    const canvas = BusinessModelCanvas.of(this.#parsed.document);
    return new ModelOutline(
      BLOCK_IDS.flatMap((blockId) => {
        const lines = canvas
          .stickiesIn(blockId)
          .map((sticky) => sticky.text)
          .filter((text) => text.trim() !== "");
        return lines.length > 0 ? [{ title: BLOCK_TITLES[blockId], lines }] : [];
      }),
    );
  }
}
