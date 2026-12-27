import type { NoteAlignment } from "../modeling/index.js";

/** The edit open on the canvas, as the label editing drives it. */
export interface ActiveEdit {
  field: HTMLElement;
  /** Puts the field over its element again, for the current zoom and scroll. */
  place: () => void;
  /** Saves the current value and closes (for Enter, blur, click outside). */
  commit: () => void;
  /** Discards and closes (only for Escape). */
  cleanup: () => void;
  /** What was typed so far, to reopen the same edit after an import. */
  snapshot: () => SuspendedEdit;
  /** Closes a popup of the editor (the label suggestions), leaving the editor open. */
  closePopup?: () => void;
}

/** An open edit taken down for an import: the element it belongs to and the uncommitted text. */
export interface SuspendedEdit {
  elementId: string;
  connection: boolean;
  /**
   * The centre of an edited note. A note has no id grammar: the import derives its id from its
   * text, so a note created since the last import comes back under another id, in the same place.
   */
  noteCentre?: { x: number; y: number } | undefined;
  /** The field's raw value (the note editor's markdown), not yet sanitized. */
  value: string;
  selectionStart?: number | undefined;
  selectionEnd?: number | undefined;
  align?: NoteAlignment | undefined;
}
