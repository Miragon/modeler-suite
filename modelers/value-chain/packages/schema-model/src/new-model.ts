import { createEmptyDocument, serializeDocument } from "./serialize.js";

/**
 * A title is one line of text: each run of white space, control characters (line breaks, U+2028
 * and U+2029 among them) and halves of a broken surrogate pair becomes one space, and the ends
 * go. A file on disk could not hold half a surrogate pair.
 */
function oneLineTitle(title: string): string {
  return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
}

/**
 * The text of a new, empty value chain with this title as its name: exactly what
 * `serializeDocument` writes for it, so the first save of a chain created from it changes nothing.
 * The title becomes one line.
 */
export function newModelText(title: string): string {
  return serializeDocument(createEmptyDocument(oneLineTitle(title)));
}
