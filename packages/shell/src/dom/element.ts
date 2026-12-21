type Child = Node | string | undefined | null | false;

/**
 * Builds the chrome's elements in one document and sets their attributes.
 */
export class ElementFactory {
  constructor(private readonly ownerDocument: Document) {}

  /** `document.createElement` with attributes and children; `undefined` attribute values are skipped. */
  create<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    attributes: Readonly<Record<string, string | undefined>> = {},
    ...children: Child[]
  ): HTMLElementTagNameMap[K] {
    const element = this.ownerDocument.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) {
      if (value !== undefined) element.setAttribute(name, value);
    }
    for (const child of children) {
      if (child === undefined || child === null || child === false) continue;
      element.append(child);
    }
    return element;
  }

  /** Sets an attribute, or removes it for `null`/`false`. */
  static toggleAttribute(element: Element, name: string, value: string | null | false): void {
    if (value === null || value === false) element.removeAttribute(name);
    else element.setAttribute(name, value);
  }
}
