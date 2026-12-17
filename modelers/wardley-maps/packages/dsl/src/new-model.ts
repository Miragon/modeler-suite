import { createEmptyMap } from "@miragon/wardley-schema-model";
import { serializeDSL } from "./serializer.js";

/**
 * A title is one line of text: each run of white space, control characters (line breaks, U+2028
 * and U+2029 among them) and halves of a broken surrogate pair becomes one space, and the ends
 * go. A line break would start a second statement, and the parser trims the line it reads.
 */
function oneLineTitle(title: string): string {
  return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
}

/**
 * The text of a new, empty map with this title: exactly what `serializeDSL` writes for it, so
 * the first save of a map created from it changes nothing. The title becomes one line; comment
 * markers in it are written as `serializeDSL` writes them.
 */
export function newModelText(title: string): string {
  return serializeDSL(createEmptyMap(oneLineTitle(title)));
}
