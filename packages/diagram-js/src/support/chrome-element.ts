/** An HTML element of the chrome a renderer builds itself (dialogs, popovers, panels). */
export class ChromeElement {
  private constructor(private readonly ownerDocument: Document) {}

  /** A new `tag` of this document with `className` and, when given, `text` as its content. */
  static of<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    text?: string,
  ): HTMLElementTagNameMap[K] {
    return new ChromeElement(document).create(tag, className, text);
  }

  create<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    text?: string,
  ): HTMLElementTagNameMap[K] {
    const created = this.ownerDocument.createElement(tag);
    created.className = className;
    if (text !== undefined) created.textContent = text;
    return created;
  }
}
