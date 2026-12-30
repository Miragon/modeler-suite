import type { ChromeDialogOptions, DialogChrome } from "../../../src/index.js";

/** A host's dialogs without the shell: each one's body in the page until it closes. */
export class TestDialogChrome implements DialogChrome {
  readonly container = document.body;
  readonly #bodies: HTMLElement[] = [];

  openDialog(options: ChromeDialogOptions) {
    const body = document.createElement("div");
    body.setAttribute("role", "dialog");
    body.className = options.className;
    this.container.append(body);
    options.render(body);
    this.#bodies.push(body);
    return {
      isOpen: () => body.isConnected,
      close: () => {
        body.remove();
        options.focusFallback();
      },
    };
  }

  /** The dialogs still open. */
  open(): readonly HTMLElement[] {
    return this.#bodies.filter((body) => body.isConnected);
  }

  /** The control with this label in the open dialog. */
  control<T extends HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(label: string): T {
    const [body] = this.open();
    const caption = [...(body?.querySelectorAll("label") ?? [])].find(
      ({ textContent }) => textContent === label,
    );
    if (!caption?.control) throw new Error(`the open dialog has no field ${label}`);
    return caption.control as T;
  }

  press(button: string): void {
    const found = [...(this.open()[0]?.querySelectorAll("button") ?? [])].find(
      ({ textContent }) => textContent === button,
    );
    if (!found) throw new Error(`the open dialog has no button ${button}`);
    found.click();
  }

  removeAll(): void {
    for (const body of this.#bodies.splice(0)) body.remove();
  }
}
