import { createEmptyBoard } from "@miragon/event-storming-schema-model";
import { escapeText, serializeDSL } from "./serializer.js";

/**
 * A title is one line of text: each run of white space, control characters (line breaks, U+2028
 * and U+2029 among them) and halves of a broken surrogate pair becomes one space, and the ends
 * go. A line break would start a second statement, and the parser trims the line it reads.
 */
function oneLineTitle(title: string): string {
  return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
}

/**
 * The text of a new, empty board with this title: exactly what `serializeDSL` writes for it, so
 * the first save of a board created from it changes nothing. The title becomes one line, and its
 * comment markers are written as a sticky's are (`//` and `/*` with U+2215), since `serializeDSL`
 * writes the title as it is and the parser would cut it at a comment.
 */
export function newModelText(title: string): string {
  return serializeDSL(createEmptyBoard(escapeText(oneLineTitle(title))));
}
