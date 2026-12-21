import { ElementFactory } from "./element.js";
import { iconElement } from "./icons.js";
import type { StatusMessage } from "./types.js";

/**
 * The status box of the chrome.
 */
export class ShellStatusBox {
  readonly element: HTMLElement;
  readonly #icon: HTMLElement;
  readonly #text: HTMLElement;
  #pending: { status: StatusMessage; timer: ReturnType<typeof setTimeout> } | undefined;

  constructor(ownerDocument: Document) {
    const elements = new ElementFactory(ownerDocument);
    this.#icon = elements.create("span", { class: "cd-shell-status-icon" });
    this.#text = elements.create("p", { class: "cd-shell-status-text" });
    this.element = elements.create(
      "div",
      { class: "cd-shell-status", "data-chrome": "status" },
      this.#icon,
      this.#text,
    );
    this.element.hidden = true;
  }

  set(status: StatusMessage | null, delayMs: number): void {
    if (status === null) {
      this.#cancelPending();
      this.element.hidden = true;
      return;
    }
    if (!this.element.hidden) {
      this.#show(status);
      return;
    }
    // Repeated invalid imports while typing keep the first timer: the box shows once the text
    // stayed invalid for the delay, not the delay after the last keystroke (guide §5.12).
    if (this.#pending) {
      this.#pending.status = status;
      return;
    }
    if (delayMs > 0) {
      const entry = { status, timer: setTimeout(() => this.#show(entry.status), delayMs) };
      this.#pending = entry;
    } else {
      this.#show(status);
    }
  }

  destroy(): void {
    this.#cancelPending();
    this.element.remove();
  }

  #cancelPending(): void {
    if (this.#pending) clearTimeout(this.#pending.timer);
    this.#pending = undefined;
  }

  #show(status: StatusMessage): void {
    this.#pending = undefined;
    const element = this.element;
    if (element.dataset.severity !== status.severity) {
      element.dataset.severity = status.severity;
      element.setAttribute("role", status.severity === "danger" ? "alert" : "status");
      this.#icon.replaceChildren(
        iconElement(status.severity === "danger" ? "circle-x" : "triangle-alert"),
      );
    }
    // An unchanged text is not written again, so role="alert" does not announce it again.
    if (this.#text.textContent !== status.text) this.#text.textContent = status.text;
    element.hidden = false;
  }
}
