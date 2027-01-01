import { newStoryDocumentText } from "egon-core/document";
import { STARTER_ICON_SET } from "./egn.js";

/**
 * A new, empty domain story with a title and the starter icons: egon-core's text of a new story
 * (`newStoryDocumentText`), exactly what its `exportText()` writes for it, so the first save of a
 * story created from it changes nothing.
 */
export class NewDomainStory {
  readonly #title: string;

  /** The title becomes one line: egon-core writes a title as it is given. */
  constructor(title: string) {
    this.#title = NewDomainStory.oneLineTitle(title);
  }

  text(): string {
    return newStoryDocumentText(this.#title, STARTER_ICON_SET);
  }

  /**
   * A title is one line of text: each run of white space, control characters (line breaks, U+2028
   * and U+2029 among them) and halves of a broken surrogate pair becomes one space, and the ends
   * go. A file on disk could not hold half a surrogate pair.
   */
  static oneLineTitle(title: string): string {
    return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
  }
}

/** The text of a new, empty domain story with this title (`NewDomainStory`). */
export function newModelText(title: string): string {
  return new NewDomainStory(title).text();
}

/** A new story without a title: what a blank file (VS Code's empty new file) opens as. */
export const EMPTY_DOCUMENT: string = newModelText("");
