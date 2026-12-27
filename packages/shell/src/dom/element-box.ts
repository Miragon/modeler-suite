/**
 * Where an element lies in the shell root.
 */
export class ElementBox {
  constructor(private readonly element: Element) {}

  /** The element's box relative to the padding box of `root` (the containing block of the islands). */
  relativeTo(root: HTMLElement) {
    const box = this.element.getBoundingClientRect();
    const origin = root.getBoundingClientRect();
    return {
      x: box.left - origin.left - root.clientLeft,
      y: box.top - origin.top - root.clientTop,
      width: box.width,
      height: box.height,
    };
  }
}
