import type { EditorModule, TextRules } from "@miragon/board-host";
import { readText, serializeText } from "@miragon/business-model-canvas-dsl";
import { createCollaborativeModeler } from "@miragon/business-model-canvas-renderer";
import "@miragon/business-model-canvas-renderer/assets/business-model-canvas.css";

/**
 * The text of a canvas as the board compares it: normalised and canonical.
 */
class CanvasText {
  constructor(private readonly text: string) {}

  /** Line endings and trailing whitespace are no change of the canvas. */
  static #normalised(text: string): string {
    return text
      .split(/\r\n|\n|\r/)
      .map((line) => line.trimEnd())
      .join("\n")
      .trimEnd();
  }

  /** The canonical form of a document text, or undefined while it is invalid. */
  static #canonical(text: string): string | undefined {
    try {
      return serializeText(readText(text).document);
    } catch {
      return undefined;
    }
  }

  same(exported: string): boolean {
    const { text } = this;
    return (
      CanvasText.#normalised(text) === CanvasText.#normalised(exported) ||
      CanvasText.#canonical(text) === exported
    );
  }
}

export const create: EditorModule["create"] = (options) => createCollaborativeModeler(options);

export const text: NonNullable<EditorModule["text"]> = (modeler): TextRules => ({
  // The file's own text while the canvas shows the same canvas, so its formatting stays.
  exported(reconciled) {
    const exported = modeler.exportText();
    return new CanvasText(reconciled).same(exported) ? reconciled : exported;
  },
  same: (candidate) => new CanvasText(candidate).same(modeler.exportText()),
});
