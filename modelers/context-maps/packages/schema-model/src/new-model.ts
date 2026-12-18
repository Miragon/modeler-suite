import { emptyDocument } from "./factory";
import { serializeDocumentText } from "./serialize";

/**
 * A title is one line of text: each run of white space, control characters (line breaks, U+2028
 * and U+2029 among them) and halves of a broken surrogate pair becomes one space, and the ends
 * go. A file on disk could not hold half a surrogate pair.
 */
function oneLineTitle(title: string): string {
  return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
}

/**
 * The text of a new, empty context map with this title: exactly what `serializeDocumentText`
 * writes for it, so the first save of a map created from it changes nothing. The title becomes
 * one line.
 */
export function newModelText(title: string): string {
  return serializeDocumentText(emptyDocument(oneLineTitle(title)));
}
