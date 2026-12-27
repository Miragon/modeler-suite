import { emptyDocument } from "./factory.js";
import { serializeDocumentText } from "./serialize.js";

/**
 * A new, empty context map with a title. Its text is exactly what `serializeDocumentText` writes
 * for it, so the first save of a map created from it changes nothing. The title becomes one line:
 * each run of white space, control characters (line breaks, U+2028 and U+2029 among them) and
 * halves of a broken surrogate pair becomes one space, and the ends go. A file on disk could not
 * hold half a surrogate pair.
 */
export class NewContextMap {
  readonly #oneLineTitle: string;

  constructor(title: string) {
    this.#oneLineTitle = title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
  }

  text(): string {
    return serializeDocumentText(emptyDocument(this.#oneLineTitle));
  }
}
