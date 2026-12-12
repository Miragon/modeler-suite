import { ModelOutline } from "@miragon/modeler-confluence/server";
import {
  describeDiagnostic,
  parseText,
  type ParseResult,
} from "@miragon/business-model-canvas-dsl";
import { BLOCK_IDS, BLOCK_TITLES } from "@miragon/business-model-canvas-schema-model";

/**
 * A canvas's `.bmc` text (YAML), read once: the errors that keep it from opening as a canvas, and
 * what a reader sees on it (the nine building blocks with their stickies, in reading order).
 */
export class CanvasReading {
  readonly #parsed: ParseResult;

  constructor(text: string) {
    this.#parsed = parseText(text);
  }

  /** The errors only: a warning is something the canvas keeps as it is. */
  findings(): string[] {
    return this.#parsed.diagnostics
      .filter((diagnostic) => diagnostic.severity === "error")
      .map(describeDiagnostic);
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
