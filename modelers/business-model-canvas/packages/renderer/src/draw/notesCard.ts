import type { Note } from "@miragon/business-model-canvas-schema-model";
import { NOTE_DOT } from "./glyph.js";

/** The class of the one hover card for a sticky, a block and the whole canvas. */
export const NOTES_CARD_CLASS = "bmc-notes-card";

const SHOWN_NOTES = 3;

/**
 * The hover card of a title: its notes, up to three and how many more, or the title alone as a
 * label.
 */
export class NotesCard {
  readonly #title: string;

  constructor(title: string) {
    this.#title = title;
  }

  /** The same card wherever notes show on hover. */
  html(notes: readonly Note[]): string {
    const more = notes.length - SHOWN_NOTES;
    return (
      `<div class="bmc-notes-card-title">${NotesCard.#escape(this.#title)}</div>` +
      notes.slice(0, SHOWN_NOTES).map(NotesCard.#noteHtml).join("") +
      (more > 0 ? `<div class="bmc-notes-card-more">+${more} more</div>` : "")
    );
  }

  /** A short label in the same card, for a control that says what it does. */
  labelHtml(): string {
    return `<div>${NotesCard.#escape(this.#title)}</div>`;
  }

  static #escape(text: string): string {
    return text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
  }

  static #noteHtml(note: Note): string {
    return `<div class="bmc-notes-card-note">${NOTE_DOT}<span>${NotesCard.#escape(note.text)}</span></div>`;
  }
}
