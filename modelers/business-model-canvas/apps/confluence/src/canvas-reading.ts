import { ModelOutline } from "@miragon/modeler-confluence/server";
import {
  describeDiagnostic,
  parseText,
  type ParseResult,
} from "@miragon/business-model-canvas-dsl";
import { BLOCK_IDS, BLOCK_TITLES } from "@miragon/business-model-canvas-schema-model";

/**
 * A canvas's `.bmc` text (YAML), read once: what the parser finds in it, and what a reader sees on
 * it (the nine building blocks with their stickies, in reading order).
 */
export class CanvasReading {
  readonly #parsed: ParseResult;

  constructor(text: string) {
    this.#parsed = parseText(text);
  }

  /**
   * Errors and warnings alike: a warning marks what the canvas does not show (a block or field it
   * does not know, such as a misspelt block, or a colour it cannot paint) or a comment the next save
   * drops, so an agent's text with one would lose something without a word.
   */
  findings(): string[] {
    return this.#parsed.diagnostics.map(describeDiagnostic);
  }

  outline(): ModelOutline {
    const { blocks } = this.#parsed.document;
    return new ModelOutline(
      BLOCK_IDS.flatMap((blockId) => {
        const stickies = blocks.find((block) => block.blockId === blockId)?.items ?? [];
        const lines = stickies.map((sticky) => sticky.text).filter((text) => text.trim() !== "");
        return lines.length > 0 ? [{ title: BLOCK_TITLES[blockId], lines }] : [];
      }),
    );
  }
}
