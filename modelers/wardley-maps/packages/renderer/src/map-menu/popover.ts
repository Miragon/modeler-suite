import { ChromeElement, randomIdSuffix } from "@miragon/modeler-diagram-js";
import type { Modeler } from "../viewer/index.js";
import { isKeyOnHiddenTarget } from "../a11y/index.js";
import { isImeCompositionKey } from "../label-editing/index.js";
import { READ_ONLY_CHANGED } from "../read-only/index.js";

/** What a popover needs of the chrome around the map; a `@miragon/modeler-shell` handle fits. */
export interface PopoverChrome {
  /** Where the popover lives (the shell root): it anchors at the dropdown's place there. */
  readonly root: HTMLElement;
  /** The control the focus returns to after Escape or Done. */
  readonly menu: { readonly trigger: HTMLElement };
}

/** Why a popover closes: the user is done, an import replaced the map, or the canvas locked. */
export type PopoverEnd = "done" | "import" | "cancel";

export interface PopoverHandle {
  open(): void;
  isOpen(): boolean;
  /** Closes as if the user were done: the previewed change becomes one edit. */
  close(): void;
  destroy(): void;
}

export interface PopoverParts {
  readonly className: string;
  readonly title: string;
  /** Fills the body (fields) and the footer (buttons) once; `done` closes like Done. */
  build(body: HTMLElement, footer: HTMLElement, done: () => void): void;
  /** Reads the map into the fields on every open; returns the field to focus. */
  opened(): HTMLElement | undefined;
  /** Commits the preview (`done`) or drops it (`import`: the map is gone, `cancel`: revert). */
  closed(end: PopoverEnd): void;
}

/**
 * A popover of guide §5.4: a menu entry that needs the canvas preview opens it at the dropdown's
 * place, without a backdrop, as a non-modal `role="dialog"` labelled by its title. Escape and a
 * click outside close it; the focus returns to the menu trigger after Escape and Done, while a
 * click outside leaves it on what was clicked.
 */
export class Popover implements PopoverHandle {
  #panel: HTMLElement | undefined;

  constructor(
    private readonly chrome: PopoverChrome,
    private readonly parts: PopoverParts,
  ) {}

  open(): void {
    this.#panel ??= this.#build();
    if (!this.#panel.hidden) return;
    this.#panel.hidden = false;
    const field = this.parts.opened();
    document.addEventListener("pointerdown", this.#onPointerDown, true);
    window.addEventListener("blur", this.#onWindowBlur);
    field?.focus();
    if (field instanceof HTMLInputElement) field.select();
  }

  isOpen(): boolean {
    return this.#panel?.hidden === false;
  }

  close(): void {
    this.end("done");
  }

  end(why: PopoverEnd, options: { returnFocus?: boolean } = {}): void {
    const panel = this.#panel;
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    document.removeEventListener("pointerdown", this.#onPointerDown, true);
    window.removeEventListener("blur", this.#onWindowBlur);
    this.parts.closed(why);
    if (options.returnFocus && !this.chrome.menu.trigger.hidden) {
      this.chrome.menu.trigger.focus({ preventScroll: true });
    }
  }

  destroy(): void {
    this.end("cancel");
    this.#panel?.remove();
    this.#panel = undefined;
  }

  /** The popover, ended by an import that replaces the map and by a lock of the canvas. */
  followingMap(modeler: Modeler): PopoverHandle {
    const onImport = () => this.end("import");
    const onReadOnly = (event: unknown) => {
      if ((event as { readOnly?: boolean }).readOnly) this.end("cancel");
    };
    modeler.on("import.done", onImport);
    modeler.on(READ_ONLY_CHANGED, onReadOnly);
    return {
      open: () => this.open(),
      isOpen: () => this.isOpen(),
      close: () => this.close(),
      destroy: () => {
        modeler.off("import.done", onImport);
        modeler.off(READ_ONLY_CHANGED, onReadOnly);
        this.destroy();
      },
    };
  }

  #build(): HTMLElement {
    const titleId = `${this.parts.className}-title-${randomIdSuffix()}`;
    const created = ChromeElement.of("div", `wardley-popover ${this.parts.className}`);
    created.setAttribute("role", "dialog");
    created.setAttribute("aria-labelledby", titleId);
    created.hidden = true;
    const title = ChromeElement.of("h2", "wardley-popover-title", this.parts.title);
    title.id = titleId;
    const body = ChromeElement.of("div", "wardley-popover-body");
    const footer = ChromeElement.of("div", "wardley-popover-footer");
    this.parts.build(body, footer, () => this.end("done", { returnFocus: true }));
    created.append(title, body, footer);
    created.addEventListener("keydown", this.#onKeyDown);
    this.chrome.root.append(created);
    return created;
  }

  readonly #onPointerDown = (event: PointerEvent): void => {
    if (this.#panel && !this.#panel.contains(event.target as Node)) this.end("done");
  };

  // A click into the IDE's workbench or another frame takes the focus without a pointerdown here.
  readonly #onWindowBlur = (): void => this.end("done");

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || isImeCompositionKey(event) || isKeyOnHiddenTarget(event)) return;
    event.preventDefault();
    event.stopPropagation();
    this.end("done", { returnFocus: true });
    Popover.#stopEscapeKeyup();
  };

  /**
   * Keeps the `keyup` of an Escape the popover took from the page: diagram-js's dragging cancels the
   * drag a tool armed from the palette waits with on any Escape `keyup` on the document, whatever its
   * target, and the popover stops the `keydown` before the shell's chrome could see it (#498). The next
   * press of Escape lets its own `keyup` through, in case the window lost the focus before this press
   * was released.
   */
  static #stopEscapeKeyup(): void {
    const onKeyup = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      release();
    };
    const onKeydown = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && !event.repeat) release();
    };
    function release(): void {
      document.removeEventListener("keyup", onKeyup, true);
      document.removeEventListener("keydown", onKeydown, true);
    }
    document.addEventListener("keyup", onKeyup, true);
    document.addEventListener("keydown", onKeydown, true);
  }

  /** A labelled field of guide §8: the label above, 4px apart, an error below it when refused. */
  static field(
    label: string,
    control: HTMLInputElement | HTMLSelectElement,
  ): { wrapper: HTMLElement; showError(message: string): void; clearError(): void } {
    const wrapper = ChromeElement.of("div", "wardley-field");
    const id = `wardley-field-${randomIdSuffix()}`;
    const caption = ChromeElement.of("label", "wardley-field-label", label);
    caption.htmlFor = id;
    control.id = id;
    control.classList.add("wardley-field-input");
    wrapper.append(caption, control);
    let error: HTMLElement | undefined;
    return {
      wrapper,
      showError(message) {
        if (!error) {
          error = ChromeElement.of("p", "wardley-field-error");
          error.id = `${id}-error`;
          error.setAttribute("role", "alert");
          wrapper.append(error);
        }
        error.textContent = message;
        control.setAttribute("aria-invalid", "true");
        control.setAttribute("aria-describedby", error.id);
      },
      clearError() {
        error?.remove();
        error = undefined;
        control.removeAttribute("aria-invalid");
        control.removeAttribute("aria-describedby");
      },
    };
  }
}
