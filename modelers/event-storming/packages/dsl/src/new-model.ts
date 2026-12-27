import { createEmptyBoard } from "@miragon/event-storming-schema-model";
import { serializeDSL, LineWriter } from "./serializer.js";

/** The title of a board as the one line the DSL writes it on. */
class BoardTitle {
  readonly #title: string;

  constructor(title: string) {
    this.#title = title;
  }

  /**
   * Runs of white space, control characters and broken surrogate halves become one space, the ends
   * go: a line break would start a second statement.
   */
  oneLine(): string {
    return this.#title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
  }
}

/**
 * A new, empty board with a title. Its text is exactly what `serializeDSL` writes for it, so its
 * first save changes nothing. The title's comment markers are defused as a sticky's are.
 */
export class NewBoard {
  readonly #title: BoardTitle;

  constructor(title: string) {
    this.#title = new BoardTitle(title);
  }

  text(): string {
    return serializeDSL(createEmptyBoard(LineWriter.escapeText(this.#title.oneLine())));
  }
}
