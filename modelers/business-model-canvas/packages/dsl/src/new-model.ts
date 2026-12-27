import { BusinessModelCanvas } from "@miragon/business-model-canvas-schema-model";
import { serializeText } from "./serialize.js";

/** The title of a new canvas, which names no canvas: both apps create one with it. */
export const NEW_CANVAS_TITLE = "New business model";

/**
 * The text of a new, empty canvas, as `serializeText` writes it, so its first save changes nothing.
 * A blank title is no title.
 */
export function newModelText(title: string): string {
  // Each run of white space, control characters (line breaks, U+2028 and U+2029 among them) and
  // halves of a broken surrogate pair becomes one space: a file on disk could not hold half a pair.
  const line = title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
  return serializeText(BusinessModelCanvas.empty(line === "" ? undefined : line).document);
}
