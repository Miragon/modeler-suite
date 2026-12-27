import { createEmptyDocument, parseDocumentJSON, serializeDocument } from "./serialize.js";
import type { ValueChainDocument } from "./types.js";

/** What a blank text (a file just created in the explorer) opens as. */
export const BLANK_DOCUMENT_NAME = "New value chain";

/**
 * The diagram a `.vc` text describes: a blank text is an empty one named `BLANK_DOCUMENT_NAME`,
 * any other text must be a valid document (`parseDocumentJSON`, which throws).
 */
export function documentFromText(text: string): ValueChainDocument {
  return text.trim() === "" ? createEmptyDocument(BLANK_DOCUMENT_NAME) : parseDocumentJSON(text);
}

/**
 * A new, empty value chain named after a title. Its text is canonical, so its first save changes
 * nothing. The title becomes one line; halves of a broken surrogate pair, which no file could
 * hold, become a space too.
 */
export class NewValueChain {
  readonly #oneLineTitle: string;

  constructor(title: string) {
    this.#oneLineTitle = title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
  }

  text(): string {
    return serializeDocument(createEmptyDocument(this.#oneLineTitle));
  }
}
