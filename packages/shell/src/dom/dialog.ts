import { defaultMessages } from "../core/index.js";
import { DialogCentre } from "./dialog-centre.js";
import { ElementFactory } from "./element.js";
import { iconElement } from "./icons.js";
import { ShellKeys } from "./keys.js";

export interface ShellDialogOptions {
  /**
   * Where the `<dialog>` lives: the shell root, or the modeler's element in an embedding host, so
   * the dialog takes its mode (`data-cd-theme`), contrast and language, and its sizes refer to this
   * element's content box (guide §5.1; no size container needed), and never exceed the window
   * minus 32px. It shows in the top layer and is centred over the part of this element that
   * shows, as long as it fits there with 16px around it, and else in the window; its backdrop
   * covers the whole window. It follows every change of the element's size or place and of what
   * shows of it (a scroll, a move, a clipping panel that shrinks) while it is open.
   */
  container: HTMLElement;
  /** The title (21px/600) and the dialog's accessible name. */
  title: string;
  /** Fills the scrolling body once, before the dialog opens: text 16px/1.6, tables and forms 13px. */
  render(body: HTMLElement): void;
  /** `aria-label` of Close; default `defaultMessages.close` ("Close"). */
  closeLabel?: string | undefined;
  /** Classes next to `cd-shell-dialog`, for the dialog's own rules. */
  className?: string | undefined;
  /** `lang` on the `<dialog>`, for a container whose language is not the tool's. */
  lang?: string | undefined;
  /** Runs once the dialog closed and left the DOM, before the focus goes back. */
  onClose?: (() => void) | undefined;
  /**
   * Where the focus goes once the dialog closed when the element that had it before the dialog
   * opened cannot take it again (removed, hidden, inert). Default: wherever the browser puts it.
   */
  focusFallback?: (() => void) | undefined;
}

/** An open dialog of `openShellDialog`; it removes itself from the DOM when it closes. */
export interface ShellDialog {
  isOpen(): boolean;
  /** Closes it as Escape, Close and a click on the backdrop do; a second call does nothing. */
  close(): void;
}

/** The shell's own teardown: closes and removes the dialog without moving the focus. */
export interface OwnedShellDialog extends ShellDialog {
  discard(): void;
}

// Page-global like the shell's mount counter: two shells bundled into one page must not share ids.
const DIALOG_COUNTER = Symbol.for("@miragon/modeler-shell.dialogs");

/**
 * A shell dialog that keeps the focus inside while it is open.
 */
export class OwnedDialog {
  readonly #options: ShellDialogOptions;
  readonly #ownerDocument: Document;
  readonly #opener: HTMLElement | SVGElement | null;
  readonly #dialog: HTMLDialogElement;
  readonly #close: HTMLButtonElement;
  readonly #body: HTMLElement;
  readonly #resizeObserver: ResizeObserver | undefined;
  #finished = false;
  #stopCentring: (() => void) | undefined;
  #pressedOnBackdrop = false;

  private constructor(options: ShellDialogOptions) {
    this.#options = options;
    this.#ownerDocument = options.container.ownerDocument;
    this.#opener = OwnedDialog.#focusedElement(this.#ownerDocument);
    const { dialog, close, body } = OwnedDialog.#build(
      options,
      new ElementFactory(this.#ownerDocument),
    );
    this.#dialog = dialog;
    this.#close = close;
    this.#body = body;
    const ResizeObserverClass = globalThis.ResizeObserver;
    this.#resizeObserver = ResizeObserverClass
      ? new ResizeObserverClass(() => this.#updateScrollStop())
      : undefined;
  }

  /** A page-unique id `cd-shell-<name>-<n>`. */
  static uniqueId(name: string): string {
    const scope = globalThis as unknown as Record<symbol, number | undefined>;
    const index = (scope[DIALOG_COUNTER] ?? 0) + 1;
    scope[DIALOG_COUNTER] = index;
    return `cd-shell-${name}-${index}`;
  }

  static #isShown(element: HTMLElement): boolean {
    if (element.closest("[hidden], [inert]")) return false;
    return (
      typeof element.checkVisibility !== "function" ||
      element.checkVisibility({ visibilityProperty: true })
    );
  }

  /** A named radio group is one Tab stop, as in the browser: its checked radio, else its first. */
  static #isRadioGroupStop(element: HTMLElement, candidates: readonly HTMLElement[]): boolean {
    if (!(element instanceof HTMLInputElement) || element.type !== "radio" || element.name === "") {
      return true;
    }
    const group = candidates.filter(
      (other): other is HTMLInputElement =>
        other instanceof HTMLInputElement &&
        other.type === "radio" &&
        other.name === element.name &&
        other.form === element.form,
    );
    return (group.find((radio) => radio.checked) ?? group[0]) === element;
  }

  /** The dialog's Tab stops in DOM order (no positive `tabindex` in the chrome, guide §5.14). */
  static #tabStops(dialog: HTMLDialogElement): HTMLElement[] {
    const candidates = [...dialog.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR)].filter(
      (element) =>
        element.tabIndex >= 0 && !element.matches(":disabled") && OwnedDialog.#isShown(element),
    );
    return candidates.filter((element) => OwnedDialog.#isRadioGroupStop(element, candidates));
  }

  /**
   * The stop after (`forward`) or before `from` in DOM order, wrapping at the dialog's ends; from
   * outside the dialog or from the `<dialog>` itself the first or the last stop.
   */
  static #adjacentStop(
    dialog: HTMLDialogElement,
    stops: readonly HTMLElement[],
    from: Element | null,
    forward: boolean,
  ): HTMLElement | undefined {
    const inside = from !== null && from !== dialog && dialog.contains(from);
    if (inside && forward) {
      const next = stops.find(
        (stop) => from.compareDocumentPosition(stop) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
      if (next) return next;
    }
    if (inside && !forward) {
      for (let index = stops.length - 1; index >= 0; index--) {
        const stop = stops[index]!;
        if (from.compareDocumentPosition(stop) & Node.DOCUMENT_POSITION_PRECEDING) return stop;
      }
    }
    return forward ? stops[0] : stops.at(-1);
  }

  /** The focus sits in another open dialog, one opened above this one: its Tab is its own. */
  static #focusInOtherDialog(dialog: HTMLDialogElement, active: Element | null): boolean {
    const owner = active?.closest("dialog") ?? null;
    return owner !== null && owner !== dialog && owner.open && !dialog.contains(owner);
  }

  static #canTakeFocus(element: HTMLElement | SVGElement): boolean {
    return (
      element.isConnected && (!(element instanceof HTMLElement) || OwnedDialog.#isShown(element))
    );
  }

  static #focusedElement(ownerDocument: Document): HTMLElement | SVGElement | null {
    const active = ownerDocument.activeElement;
    if (!active || active === ownerDocument.body) return null;
    return active instanceof HTMLElement || active instanceof SVGElement ? active : null;
  }

  static #outside(dialog: HTMLDialogElement, event: MouseEvent): boolean {
    const box = dialog.getBoundingClientRect();
    return (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    );
  }

  /** The `<dialog>` with its header (title, Close) and the body `options.render` filled. */
  static #build(options: ShellDialogOptions, elements: ElementFactory) {
    const titleId = OwnedDialog.uniqueId("dialog-title");
    const dialog = elements.create("dialog", {
      class: options.className ? `cd-shell-dialog ${options.className}` : "cd-shell-dialog",
      "aria-labelledby": titleId,
      lang: options.lang,
    });
    const close = elements.create(
      "button",
      {
        type: "button",
        class: "cd-shell-dialog-close",
        "aria-label": options.closeLabel ?? defaultMessages.close,
      },
      iconElement("x"),
    );
    const header = elements.create(
      "div",
      { class: "cd-shell-dialog-header" },
      elements.create("h2", { class: "cd-shell-dialog-title", id: titleId }, options.title),
      close,
    );
    const body = elements.create("div", { class: "cd-shell-dialog-body" });
    options.render(body);
    dialog.append(header, body);
    return { dialog, close, body };
  }

  /**
   * A dialog of guide §8: a native `<dialog>` opened with `showModal()`, so it lies in the top layer
   * above every island and the page behind it is inert, with a header (title, Close) and a scrolling
   * body, centred over its container (see `ShellDialogOptions.container`). Escape, Close and a click
   * on the backdrop close it; the focus stays inside (Tab and Shift+Tab wrap, also in a VS Code
   * webview, whose Tab would otherwise leave for the workbench) and returns to the element that had
   * it before. The dialog is built on open and removed on close.
   */
  static open(options: ShellDialogOptions): OwnedShellDialog {
    return new OwnedDialog(options).#show();
  }

  #show(): OwnedShellDialog {
    const dialog = this.#dialog;
    this.#close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("pointerdown", this.#onPointerDown);
    dialog.addEventListener("click", this.#onClick);
    dialog.addEventListener("close", () => this.#finish(true));
    this.#options.container.append(dialog);
    try {
      dialog.showModal();
    } catch (error) {
      dialog.remove();
      throw error;
    }
    this.#stopCentring = new DialogCentre(dialog, this.#options.container).follow();
    this.#ownerDocument.addEventListener("keydown", this.#onTab);
    this.#ownerDocument.addEventListener("keydown", this.#onEscape, true);
    this.#resizeObserver?.observe(this.#body);
    this.#updateScrollStop();

    return {
      isOpen: () => !this.#finished && dialog.open,
      close: () => this.#finish(true),
      discard: () => this.#finish(false),
    };
  }

  /** A body that scrolls is a Tab stop, so the keyboard can scroll it (in every engine alike). */
  #updateScrollStop(): void {
    const body = this.#body;
    const scrolls = body.scrollHeight > body.clientHeight + 1;
    if (scrolls === body.hasAttribute("tabindex")) return;
    if (scrolls) {
      body.setAttribute("tabindex", "0");
      return;
    }
    const bodyHadFocus = this.#ownerDocument.activeElement === body;
    body.removeAttribute("tabindex");
    // The browser would drop the focus of an element that is no Tab stop any more to <body>.
    if (bodyHadFocus) {
      OwnedDialog.#adjacentStop(
        this.#dialog,
        OwnedDialog.#tabStops(this.#dialog),
        body,
        true,
      )?.focus();
    }
  }

  /**
   * Moves the focus between the dialog's stops itself: the browser's Tab would leave the dialog at
   * its ends, and WebKit's Shift+Tab skips Close and lands on the `<dialog>`.
   */
  readonly #onTab = (event: KeyboardEvent): void => {
    const dialog = this.#dialog;
    if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.defaultPrevented || !dialog.open) return;
    const active = this.#ownerDocument.activeElement;
    if (OwnedDialog.#focusInOtherDialog(dialog, active)) return;
    const target = OwnedDialog.#adjacentStop(
      dialog,
      OwnedDialog.#tabStops(dialog),
      active,
      !event.shiftKey,
    );
    if (!target) {
      event.preventDefault();
      return;
    }
    target.focus();
    // Behind a newer modal dialog this one is inert and takes no focus: the browser's Tab goes on.
    if (this.#ownerDocument.activeElement === target) event.preventDefault();
  };

  // In the capture phase, so a listener that stops the key on its way up (the shell's own in the
  // IDE host, a host page's) cannot keep it from here.
  readonly #onEscape = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && this.#dialog.open) {
      new ShellKeys(this.#ownerDocument).stopEscapeKeyup();
    }
  };

  readonly #onPointerDown = (event: PointerEvent): void => {
    this.#pressedOnBackdrop =
      event.target === this.#dialog && OwnedDialog.#outside(this.#dialog, event);
  };

  // A press that started on the panel (selecting text, then releasing outside) is no backdrop click.
  readonly #onClick = (event: MouseEvent): void => {
    const onBackdrop =
      this.#pressedOnBackdrop &&
      event.target === this.#dialog &&
      OwnedDialog.#outside(this.#dialog, event);
    this.#pressedOnBackdrop = false;
    if (onBackdrop) this.#dialog.close();
  };

  #finish(restoreFocus: boolean): void {
    if (this.#finished) return;
    this.#finished = true;
    const dialog = this.#dialog;
    this.#ownerDocument.removeEventListener("keydown", this.#onTab);
    this.#ownerDocument.removeEventListener("keydown", this.#onEscape, true);
    this.#stopCentring?.();
    this.#resizeObserver?.disconnect();
    if (dialog.open) dialog.close();
    dialog.remove();
    this.#options.onClose?.();
    if (!restoreFocus) return;
    const opener = this.#opener;
    if (opener && OwnedDialog.#canTakeFocus(opener)) opener.focus({ preventScroll: true });
    if (!opener || this.#ownerDocument.activeElement !== opener) this.#options.focusFallback?.();
  }
}

const TABBABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button",
  "input",
  "select",
  "textarea",
  "iframe",
  "summary",
  "[tabindex]",
  '[contenteditable]:not([contenteditable="false"])',
].join(", ");

/**
 * Opens a dialog of guide §8 in `options.container`, with or without a mounted shell (an embedding
 * host such as designIQ): see `openOwnedShellDialog`. Load `@miragon/modeler-shell/shell.css`
 * (after the tokens) for its look.
 */
export function openShellDialog(options: ShellDialogOptions): ShellDialog {
  const { isOpen, close } = OwnedDialog.open(options);
  return { isOpen, close };
}
