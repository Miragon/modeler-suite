/**
 * The modeler's own dialogs (guide §8): a native modal `<dialog>` in the chrome's root, built on the
 * first open; `destroy()` removes it, as the chrome removes only what it added.
 */

import { ChromeElement } from "@miragon/modeler-diagram-js";
import { ICON_X, IconMarkup } from "../draw/index.js";

/** What a dialog needs of the chrome around the diagram; a `@miragon/modeler-shell` handle fits. */
export interface DialogChrome {
  /** Where the dialog lives (the shell root), so it shares the chrome's mode and fonts. */
  readonly root: HTMLElement;
  readonly messages: { readonly close: string };
  /** The control the focus returns to when the one that opened the dialog is gone. */
  readonly menu: { readonly trigger: HTMLElement };
}

export interface ChromeDialog {
  open(): void;
  isOpen(): boolean;
  close(): void;
  destroy(): void;
}

export interface ChromeDialogSpec {
  /** Class of the `<dialog>` next to `tt-dialog`, for the dialog's own rules. */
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

/** A modal <dialog> in the chrome's root and the parts it is built of. */
export class ModalDialog implements ChromeDialog {
  readonly #chrome: DialogChrome;
  readonly #spec: ChromeDialogSpec;
  #dialog: HTMLDialogElement | undefined;
  #opener: Element | null = null;

  constructor(chrome: DialogChrome, spec: ChromeDialogSpec) {
    this.#chrome = chrome;
    this.#spec = spec;
  }

  static button(label: string, primary: boolean): HTMLButtonElement {
    const className = primary
      ? "tt-dialog__button tt-dialog__button--primary"
      : "tt-dialog__button";
    const created = ChromeElement.of("button", className, label);
    created.type = primary ? "submit" : "button";
    return created;
  }

  static #canTakeFocus(target: Element | null): target is HTMLElement | SVGElement {
    if (!(target instanceof HTMLElement || target instanceof SVGElement)) return false;
    return target.isConnected && target !== target.ownerDocument.body;
  }

  // Own properties, not methods: a host may take the dialog's functions apart from it.
  readonly open = (): void => {
    this.#dialog ??= this.#build();
    if (this.#dialog.open) return;
    this.#opener = this.#dialog.ownerDocument.activeElement;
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
    this.#opener = null;
  };

  #header(onClose: () => void): HTMLElement {
    const head = ChromeElement.of("header", "tt-dialog__header");
    const title = ChromeElement.of("h2", "tt-dialog__title", this.#spec.title);
    title.id = this.#spec.titleId;
    const close = ChromeElement.of("button", "tt-dialog__close");
    close.type = "button";
    close.setAttribute("aria-label", this.#chrome.messages.close);
    close.innerHTML = new IconMarkup(ICON_X).svg();
    close.addEventListener("click", onClose);
    head.append(title, close);
    return head;
  }

  /** Back to the control that opened the dialog (the menu trigger after a menu entry). */
  #returnFocus(): void {
    const target = this.#opener;
    this.#opener = null;
    if (ModalDialog.#canTakeFocus(target)) {
      target.focus({ preventScroll: true });
      if (target.ownerDocument.activeElement === target) return;
    }
    const { trigger } = this.#chrome.menu;
    if (!trigger.hidden) trigger.focus({ preventScroll: true });
  }

  #build(): HTMLDialogElement {
    const created = ChromeElement.of("dialog", `tt-dialog ${this.#spec.className}`);
    created.setAttribute("aria-labelledby", this.#spec.titleId);
    const close = (): void => created.close();
    const panel = ChromeElement.of("div", "tt-dialog__panel");
    panel.append(this.#header(close), ...this.#spec.content(close));
    created.append(panel);
    // A click on the backdrop targets the <dialog> itself, but so does a text selection that
    // started in a field and ended outside the panel; only a press that began there closes it.
    let pressedOnBackdrop = false;
    created.addEventListener("pointerdown", (event) => {
      pressedOnBackdrop = event.target === created;
    });
    created.addEventListener("click", (event) => {
      if (event.target === created && pressedOnBackdrop) created.close();
      pressedOnBackdrop = false;
    });
    created.addEventListener("close", () => this.#returnFocus());
    this.#chrome.root.append(created);
    return created;
  }
}
