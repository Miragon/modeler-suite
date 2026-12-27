import type { EditorModule, TextRules } from "@miragon/board-host";
import { createCollaborativeModeler } from "@miragon/value-chain-renderer";
import "@miragon/value-chain-renderer/assets/value-chain.css";
import {
  BLANK_DOCUMENT_NAME,
  createEmptyDocument,
  parseDocumentJSON,
  serializeDocument,
} from "@miragon/value-chain-schema-model";

/**
 * The text of a value chain as the board compares it.
 */
class ChainText {
  constructor(private readonly text: string) {}

  /** The canonical form of a document text, or undefined while it is invalid. */
  canonical(): string | undefined {
    const { text } = this;
    try {
      return serializeDocument(
        text.trim() === "" ? createEmptyDocument(BLANK_DOCUMENT_NAME) : parseDocumentJSON(text),
      );
    } catch {
      return undefined;
    }
  }
}

export const create: EditorModule["create"] = (options) => createCollaborativeModeler(options);

export const text: NonNullable<EditorModule["text"]> = (modeler): TextRules => ({
  // The file's own text while the canvas shows the same diagram, so its formatting stays.
  exported(reconciled) {
    const exported = modeler.exportText();
    return new ChainText(reconciled).canonical() === exported ? reconciled : exported;
  },
  same: (candidate) => new ChainText(candidate).canonical() === modeler.exportText(),
});
