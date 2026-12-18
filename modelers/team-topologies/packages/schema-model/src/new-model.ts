import { emptyDocument } from "./factory";
import { serializeDocument } from "./serialize";

/**
 * A title is one line of text: each run of white space, control characters (line breaks, U+2028
 * and U+2029 among them) and halves of a broken surrogate pair becomes one space, and the ends
 * go. A file on disk could not hold half a surrogate pair.
 */
function oneLineTitle(title: string): string {
  return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
}

/**
 * The text of a new, empty team topology with this title: exactly what `serializeDocument` writes
 * for it, so the first save of a model created from it changes nothing. The title becomes one
 * line.
 */
export function newModelText(title: string): string {
  return serializeDocument(emptyDocument(oneLineTitle(title)));
}
