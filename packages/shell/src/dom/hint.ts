import type { Insets, ShellMessages } from "../core/index.js";
import { ElementFactory } from "./element.js";
import type { EmptyHintOptions } from "./types.js";

/**
 * The hint an empty canvas shows.
 */
export class ShellEmptyHint {
  readonly element: HTMLElement;

  constructor(ownerDocument: Document, messages: ShellMessages, options: EmptyHintOptions) {
    const elements = new ElementFactory(ownerDocument);
    const { onInsertExample } = options;
    const action = onInsertExample
      ? elements.create(
          "button",
          { type: "button", class: "cd-shell-hint-action" },
          messages.insertExample,
        )
      : undefined;
    action?.addEventListener("click", () => onInsertExample?.());
    this.element = elements.create(
      "div",
      { class: "cd-shell-hint" },
      elements.create("p", { class: "cd-shell-hint-text" }, messages.emptyHint),
      action,
    );
    this.element.hidden = true;
  }

  isShown(): boolean {
    return !this.element.hidden;
  }

  setShown(shown: boolean): void {
    this.element.hidden = !shown;
  }

  /** Centres the hint in the free rectangle of the fit (guide §13.5). */
  place({ top, right, bottom, left }: Insets): void {
    this.element.style.inset = `${top}px ${right}px ${bottom}px ${left}px`;
  }

  destroy(): void {
    this.element.remove();
  }
}
