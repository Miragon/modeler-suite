import type { ChromeDialog } from "./chrome-dialog.js";

/** The one dialog of a story at a time: the next one takes the place of the one that is open. */
export class DialogSlot {
  #dialog: ChromeDialog | undefined;

  show(open: () => ChromeDialog): void {
    this.close();
    this.#dialog = open();
  }

  close(): void {
    this.#dialog?.close();
    this.#dialog = undefined;
  }
}
