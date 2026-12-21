import { ElementFactory } from "./element.js";
import type { InspectorHandle, InspectorOptions } from "./types.js";

/**
 * The inspector slot of the chrome.
 */
export class ShellInspector implements InspectorHandle {
  readonly element: HTMLElement;

  constructor(
    ownerDocument: Document,
    options: InspectorOptions,
    private readonly onChange: (open: boolean) => void,
  ) {
    this.element = new ElementFactory(ownerDocument).create("aside", {
      class: "cd-shell-inspector",
      "data-chrome": "inspector",
      "aria-label": options.label,
    });
    this.element.hidden = true;
  }

  isOpen(): boolean {
    return !this.element.hidden;
  }

  open(): void {
    this.#setOpen(true);
  }

  close(): void {
    this.#setOpen(false);
  }

  destroy(): void {
    this.element.remove();
  }

  #setOpen(open: boolean): void {
    if (open === !this.element.hidden) return;
    this.element.hidden = !open;
    this.onChange(open);
  }
}
