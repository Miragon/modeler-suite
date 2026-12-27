import { KeyPress, isTextField } from "../core/index.js";

export interface WebAppKeyActions {
  /** Cmd/Ctrl+O */
  open(): void;
  /** Cmd/Ctrl+S, after a label being typed was committed */
  save(): void;
  /** Whether a replaced document can be taken back, and taking it back (Cmd/Ctrl+Z). */
  readonly replacement: { isOffered(): boolean; takeBack(): void };
  canvasCanUndo(): boolean;
  startScreenShown(): boolean;
  /**
   * Whether `save` commits what is being typed itself (`WebCanvas.commitPendingEdits`), so the
   * focus stays where the canvas leaves it; default: a text field is left before the save.
   */
  readonly saveCommitsTyping?: boolean | undefined;
  /**
   * Whether Cmd/Ctrl+O and Cmd/Ctrl+S run in the capture phase, before the page's own key
   * handling: for a canvas whose label editor keeps its keys from the page
   * (`WebCanvas.fileKeysBeforeCanvas`). Default: after it, as Cmd/Ctrl+Z.
   */
  readonly fileKeysBeforeCanvas?: boolean | undefined;
}

/**
 * The web app's own keys: Cmd/Ctrl+O opens a file, Cmd/Ctrl+S saves the document's file, and
 * Cmd/Ctrl+Z takes back a replaced document while the canvas has nothing to undo (the import
 * cleared its history, and the toast's button is far down the tab order).
 */
export class WebAppKeys {
  readonly #window: Window;
  readonly #actions: WebAppKeyActions;
  readonly #onKeydown = (event: KeyboardEvent): void => this.#handle(event);
  readonly #onFileKeydown = (event: KeyboardEvent): void => this.#handleFileKey(event);

  constructor(window: Window, actions: WebAppKeyActions) {
    this.#window = window;
    this.#actions = actions;
    window.addEventListener("keydown", this.#onKeydown);
    if (actions.fileKeysBeforeCanvas) window.addEventListener("keydown", this.#onFileKeydown, true);
  }

  detach(): void {
    this.#window.removeEventListener("keydown", this.#onKeydown);
    this.#window.removeEventListener("keydown", this.#onFileKeydown, true);
  }

  #modalOpen(): boolean {
    return this.#window.document.querySelector("dialog:modal") !== null;
  }

  #handle(event: KeyboardEvent): void {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    this.#takeBackReplacement(event);
    if (!this.#actions.fileKeysBeforeCanvas) this.#handleFileKey(event);
  }

  #handleFileKey(event: KeyboardEvent): void {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
    const key = event.key.toLowerCase();
    if ((key !== "o" && key !== "s") || event.isComposing) return;
    // Never the browser's "Open file" or "Save page as" instead, also not over a dialog.
    event.preventDefault();
    if (event.repeat || this.#modalOpen()) return;
    if (key === "o") {
      this.#actions.open();
      return;
    }
    // The start screen has no document yet to save (guide §8: only the card and the legal line).
    if (this.#actions.startScreenShown()) return;
    // A label being typed belongs in the file: leaving the field commits it.
    const active = this.#window.document.activeElement;
    if (!this.#actions.saveCommitsTyping && active instanceof HTMLElement && isTextField(active)) {
      active.blur();
    }
    this.#actions.save();
  }

  #takeBackReplacement(event: KeyboardEvent): void {
    const { replacement } = this.#actions;
    if (!replacement.isOffered() || event.shiftKey || event.isComposing) return;
    if (!KeyPress.of(event).isUndoRedo()) return;
    // Cmd/Ctrl+Y is redo; the typed letter decides (QWERTZ swaps the keys), as in KeyPress.isUndoRedo.
    const ascii = event.key.length === 1 && event.key.charCodeAt(0) < 0x80;
    if ((ascii ? event.key.toLowerCase() : event.code === "KeyZ" ? "z" : "") !== "z") return;
    if (isTextField(event.target) || this.#modalOpen() || this.#actions.canvasCanUndo()) return;
    event.preventDefault();
    if (!event.repeat) replacement.takeBack();
  }
}
