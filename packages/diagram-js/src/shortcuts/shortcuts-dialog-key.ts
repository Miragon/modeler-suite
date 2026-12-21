// The rule of the shell's isTextField, which a renderer does not import.
const TEXT_FIELD =
  "input, textarea, select, [contenteditable]:not([contenteditable='false']), .monaco-editor";
const DIALOG = 'dialog, [role="dialog"], [role="alertdialog"]';

/**
 * When the key of the "Keyboard shortcuts…" dialog opens it: the plain key, not in a text field,
 * not in an input method's composition and not over a dialog that shows on its page.
 */
export class ShortcutsDialogKey {
  readonly #key: string;
  readonly #page: ParentNode;

  constructor(key: string, page: ParentNode) {
    this.#key = key;
    this.#page = page;
  }

  /** `event` is the key alone, outside a text field, and nobody handled it yet. */
  opens(event: KeyboardEvent): boolean {
    return (
      event.key === this.#key &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !event.isComposing &&
      !event.defaultPrevented &&
      !ShortcutsDialogKey.#isTextField(event.target)
    );
  }

  /** A dialog of the page shows: an open `<dialog>` or a visible dialog role. */
  dialogShown(): boolean {
    return [...this.#page.querySelectorAll(DIALOG)].some(ShortcutsDialogKey.#isShown);
  }

  static #isTextField(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return (
      (target as HTMLElement).isContentEditable === true ||
      ((target as { editContext?: unknown }).editContext ?? null) !== null ||
      target.closest(TEXT_FIELD) !== null
    );
  }

  static #isShown(dialog: Element): boolean {
    if (dialog instanceof HTMLDialogElement) return dialog.open;
    return (
      dialog.closest("[hidden]") === null && dialog.checkVisibility({ visibilityProperty: true })
    );
  }
}
