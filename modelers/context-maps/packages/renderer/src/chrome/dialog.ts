import { ChromeElement } from "@miragon/modeler-diagram-js";
import { LucideIcon } from "../draw/index.js";

/** What a dialog needs of the chrome around the map; a `@miragon/modeler-shell` handle fits. */
export interface DialogChrome {
  /** Where the dialog lives (the shell root), so it shares the chrome's mode and fonts. */
  readonly root: HTMLElement;
  readonly messages: { readonly close: string };
  /** The control the focus returns to once the dialog closes. */
  readonly menu: { readonly trigger: HTMLElement };
}

export interface ChromeDialog {
  open(): void;
  isOpen(): boolean;
  close(): void;
  destroy(): void;
}

export interface ChromeDialogSpec {
  /** Class of the `<dialog>` next to `cm-dialog`, for the dialog's own rules. */
  readonly className: string;
  readonly titleId: string;
  readonly title: string;
  /** The parts below the header, built once on the first open. */
  content(close: () => void): Node[];
  /** Runs before every open, while the dialog is still closed. */
  beforeOpen?(): void;
  /** Runs after every open, once the dialog shows and holds the focus. */
  afterOpen?(): void;
}

/**
 * A native modal <dialog> in the chrome's root (guide §8), built on the first open. The host calls
 * `destroy()` with the diagram's teardown: the chrome removes only what it added itself.
 */
export class ModalChromeDialog implements ChromeDialog {
  readonly #chrome: DialogChrome;
  readonly #spec: ChromeDialogSpec;
  #dialog: HTMLDialogElement | undefined;

  constructor(chrome: DialogChrome, spec: ChromeDialogSpec) {
    this.#chrome = chrome;
    this.#spec = spec;
  }

  // Own properties, not methods: a host may take the dialog's functions apart from it.
  readonly open = (): void => {
    this.#dialog ??= this.#build();
    if (this.#dialog.open) return;
    this.#spec.beforeOpen?.();
    this.#dialog.showModal();
    this.#spec.afterOpen?.();
  };

  readonly close = (): void => {
    this.#dialog?.close();
  };

  readonly isOpen = (): boolean => this.#dialog?.open === true;

  readonly destroy = (): void => {
    this.#dialog?.remove();
    this.#dialog = undefined;
  };

  #header(onClose: () => void): HTMLElement {
    const head = ChromeElement.of("header", "cm-dialog-header");
    const title = ChromeElement.of("h3", "cm-dialog-title", this.#spec.title);
    title.id = this.#spec.titleId;
    const close = ChromeElement.of("button", "cm-dialog-close");
    close.type = "button";
    close.setAttribute("aria-label", this.#chrome.messages.close);
    close.innerHTML = new LucideIcon("x").chrome();
    close.addEventListener("click", onClose);
    head.append(title, close);
    return head;
  }

  #build(): HTMLDialogElement {
    const chrome = this.#chrome;
    const created = ChromeElement.of("dialog", `cm-dialog ${this.#spec.className}`);
    created.setAttribute("aria-labelledby", this.#spec.titleId);
    const close = (): void => created.close();
    const panel = ChromeElement.of("div", "cm-dialog-panel");
    panel.append(this.#header(close), ...this.#spec.content(close));
    created.append(panel);
    // A click on the backdrop targets the <dialog> itself; the panel covers all of its own box.
    created.addEventListener("click", (event) => {
      if (event.target === created) created.close();
    });
    created.addEventListener("close", () => {
      if (!chrome.menu.trigger.hidden) chrome.menu.trigger.focus({ preventScroll: true });
    });
    chrome.root.append(created);
    return created;
  }
}
