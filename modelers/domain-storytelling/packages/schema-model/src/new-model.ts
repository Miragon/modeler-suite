import { EGN_VERSION, STARTER_ICON_SET } from "./egn.js";

/**
 * A new, empty domain story with a title and the starter icons: exactly what egon-core's
 * `exportText()` writes for it, so the first save of a story created from it changes nothing.
 */
export class NewDomainStory {
  readonly #title: string;

  /** The title becomes one line. */
  constructor(title: string) {
    this.#title = NewDomainStory.#oneLine(title);
  }

  /**
   * Written the way egon-core's canonical writer writes this shape: two spaces of indent, the
   * known fields in its order, one final line break. `JSON.stringify` matches it here because no
   * key of this document reads as an integer.
   */
  text(): string {
    const document = {
      iconSet: STARTER_ICON_SET,
      domainStory: {
        businessObjects: [],
        title: this.#title,
        description: "",
        version: EGN_VERSION,
      },
    };
    return `${JSON.stringify(document, null, 2)}\n`;
  }

  /**
   * A title is one line of text: each run of white space, control characters (line breaks, U+2028
   * and U+2029 among them) and halves of a broken surrogate pair becomes one space, and the ends
   * go. A file on disk could not hold half a surrogate pair.
   */
  static #oneLine(title: string): string {
    return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
  }
}

/** The text of a new, empty domain story with this title (`NewDomainStory`). */
export function newModelText(title: string): string {
  return new NewDomainStory(title).text();
}

/** A new story without a title: what a blank file (VS Code's empty new file) opens as. */
export const EMPTY_DOCUMENT: string = newModelText("");
