/** The caret of a `contenteditable` field, such as the label editor's. */
export class EditableCaret {
  private constructor(private readonly field: HTMLElement) {}

  /** Puts the caret after the field's last character, with nothing selected. */
  static toEnd(field: HTMLElement): void {
    new EditableCaret(field).moveToEnd();
  }

  moveToEnd(): void {
    const range = document.createRange();
    range.selectNodeContents(this.field);
    range.collapse(false);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }
}
