import { ChromeElement, randomIdSuffix } from "@miragon/modeler-diagram-js";
import { CLOSE_ICON } from "./dom.js";

/** What a dialog needs of the chrome around the map; a `@miragon/modeler-shell` handle fits. */
export interface DialogChrome {
  /** Where the dialog lives (the shell root), so it shares the chrome's mode and fonts. */
  readonly root: HTMLElement;
  readonly messages: { readonly close: string };
  /** The control the focus returns to once the dialog closes. */
  readonly menu: { readonly trigger: HTMLElement };
}

export interface MapDialog {
  open(): void;
  isOpen(): boolean;
  close(): void;
  destroy(): void;
}

export interface MapDialogParts {
  /** Class of the `<dialog>` next to `wardley-dialog`, for the dialog's own rules. */
  readonly className: string;
  readonly title: string;
  /** The parts below the header (body, footer), built once on the first open. */
  content(close: () => void): Node[];
  /** Runs before every open, while the dialog is still closed. */
  beforeOpen?(): void;
  /** Runs after every open, once the dialog shows and holds the focus. */
  afterOpen?(): void;
  /** Runs after every close, before the focus goes back. */
  afterClose?(): void;
}

/** A footer button of guide §8: primary (the confirming action), secondary or ghost. */
export function dialogButton(
  label: string,
  variant: "primary" | "secondary" | "ghost",
): HTMLButtonElement {
  const created = ChromeElement.of("button", "wardley-button", label);
  created.type = "button";
  created.dataset["variant"] = variant;
  return created;
}

/**
 * A dialog of the map's chrome (guide §8, "Modeler dialogs" of the shell's API): a native modal
 * <dialog> inside the chrome's root, so the browser keeps the focus inside it and closes it on
 * Escape. Built on the first open and kept (closed) afterwards; `destroy()` removes it. The host
 * calls it with the diagram's teardown, since the chrome removes only what it added itself.
 */
export function createMapDialog(chrome: DialogChrome, parts: MapDialogParts): MapDialog {
  const dialog = new ChromeDialog(chrome, parts);
  // A plain handle, as before the dialog was a class: its functions work taken off the object.
  return {
    open: () => dialog.open(),
    isOpen: () => dialog.isOpen(),
    close: () => dialog.close(),
    destroy: () => dialog.destroy(),
  };
}

class ChromeDialog implements MapDialog {
  readonly #chrome: DialogChrome;
  readonly #parts: MapDialogParts;
  #dialog: HTMLDialogElement | undefined;

  constructor(chrome: DialogChrome, parts: MapDialogParts) {
    this.#chrome = chrome;
    this.#parts = parts;
  }

  open(): void {
    this.#dialog ??= this.#build();
    if (this.#dialog.open) return;
    this.#parts.beforeOpen?.();
    this.#dialog.showModal();
    this.#parts.afterOpen?.();
  }

  close(): void {
    this.#dialog?.close();
  }

  isOpen(): boolean {
    return this.#dialog?.open === true;
  }

  destroy(): void {
    this.#dialog?.remove();
    this.#dialog = undefined;
  }

  #build(): HTMLDialogElement {
    const chrome = this.#chrome;
    const parts = this.#parts;
    // Ids stay unique when two maps share a page (two webviews never do, a web page may).
    const titleId = `${parts.className}-title-${randomIdSuffix()}`;
    const created = ChromeElement.of("dialog", `wardley-dialog ${parts.className}`);
    created.setAttribute("aria-labelledby", titleId);
    const close = () => created.close();
    const panel = ChromeElement.of("div", "wardley-dialog-panel");
    panel.append(
      ChromeDialog.#header(chrome, parts.title, titleId, close),
      ...parts.content(close),
    );
    created.append(panel);
    // A press that started on the panel (selecting text, then releasing outside) is no backdrop
    // click; the panel covers all of the dialog's own box, so the backdrop is the dialog itself.
    let pressedOnBackdrop = false;
    created.addEventListener("pointerdown", (event) => {
      pressedOnBackdrop = event.target === created;
    });
    created.addEventListener("click", (event) => {
      if (event.target === created && pressedOnBackdrop) created.close();
      pressedOnBackdrop = false;
    });
    created.addEventListener("close", () => {
      parts.afterClose?.();
      if (!chrome.menu.trigger.hidden) chrome.menu.trigger.focus({ preventScroll: true });
    });
    chrome.root.append(created);
    return created;
  }

  static #header(
    chrome: DialogChrome,
    title: string,
    titleId: string,
    onClose: () => void,
  ): HTMLElement {
    const head = ChromeElement.of("header", "wardley-dialog-header");
    const heading = ChromeElement.of("h3", "wardley-dialog-title", title);
    heading.id = titleId;
    const close = ChromeElement.of("button", "wardley-dialog-close");
    close.type = "button";
    close.setAttribute("aria-label", chrome.messages.close);
    close.innerHTML = CLOSE_ICON;
    close.addEventListener("click", onClose);
    head.append(heading, close);
    return head;
  }
}
