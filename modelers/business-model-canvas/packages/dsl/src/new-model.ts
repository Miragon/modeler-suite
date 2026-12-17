import { createEmptyDocument } from "@miragon/business-model-canvas-schema-model";
import { serializeText } from "./serialize.js";

/**
 * A title is one line of text: each run of white space, control characters (line breaks, U+2028
 * and U+2029 among them) and halves of a broken surrogate pair becomes one space, and the ends
 * go. A file on disk could not hold half a surrogate pair.
 */
function oneLineTitle(title: string): string {
  return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
}

/**
 * The text of a new, empty canvas with this title: exactly what `serializeText` writes for it, so
 * the first save of a canvas created from it changes nothing. The title becomes one line; a blank
 * one is no title, as the canvas's title field takes it (`withTitle`), and a canvas without one
 * is an empty text.
 */
export function newModelText(title: string): string {
  const line = oneLineTitle(title);
  return serializeText(createEmptyDocument(line === "" ? undefined : line));
}
