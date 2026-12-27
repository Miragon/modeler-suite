import {
  PRERENDERED_ATTRIBUTE,
  ariaKeyShortcutsFromLabel,
  type ShellMessages,
} from "../../core/index.js";
import { ElementFactory } from "../element.js";
import type { EmptyStateOptions, FileMenuAction } from "../types.js";

export interface EmptyStateContext {
  ownerDocument: Document;
  messages: ShellMessages;
  options: EmptyStateOptions;
  /** The drop hint under the buttons; `undefined` without a drop zone. */
  dropHint: string | undefined;
  /**
   * The File group's "Open…": the hint offers it as a text link, the keyboard's way to a file
   * while the start screen hides the menu and a drop needs a pointer. `undefined` without one.
   */
  open?: FileMenuAction | undefined;
  /** `id` of the title, the section's `aria-labelledby`. */
  titleId: string;
  /** Runs before `onNewDiagram` / `onShowExample`: the shell hides the card and moves the focus. */
  onLeave(): void;
}

interface EmptyStateController {
  /** The `<section data-chrome="empty-state">`. */
  readonly element: HTMLElement;
  isShown(): boolean;
  setShown(shown: boolean): void;
  /** Focuses "New diagram", the card's first button. */
  focus(): void;
  destroy(): void;
}

/** The Komet's size on the card (guide §8). */
const KOMET_SIZE = "64";

/** On the card while it continues the static one of index.html in place, without its rise-in. */
const CONTINUES_PRERENDERED_ATTRIBUTE = "data-continues-prerendered";

/**
 * The web app's start screen without a document.
 *
 * `<section class="cd-shell-empty-state" data-chrome="empty-state" aria-labelledby>` (guide §8):
 * centred in the container, `min(400px, 100cqw − 24px)` wide, glass, `shadow-2`, radius `lg`,
 * padding `32px 40px`, content centred with 16px gaps: `<img src=komet width=64 height=64
 * alt="">`, `<h1>` title 21px/600, help 16px/1.6 `--cd-ui-text-leise`, then the buttons side by
 * side with 8px gap, 36px high (`cd-shell-button`): primary "New diagram" first, ghost "Show
 * example", then the drop hint 13px `--cd-ui-text-leise`. With the File group's "Open…" the hint
 * ends in a text link `messages.openFileLink` in `--cd-ui-link` (and its shortcut chip in Geist
 * Mono): not a third action, the keyboard's way to open a file. Opening keeps the card until the
 * modeler leaves it (`setEmptyState(false)` after the file loaded). Layer 20, `hidden` until
 * `setShown(true)`. It takes the place of the static start screen of index.html, if the page has
 * one, and continues it without its rise-in.
 */
export class WebEmptyState implements EmptyStateController {
  readonly element: HTMLElement;
  readonly #context: EmptyStateContext;
  readonly #elements: ElementFactory;
  readonly #newDiagram: HTMLButtonElement;

  constructor(context: EmptyStateContext) {
    const { ownerDocument, messages, options, titleId } = context;
    this.#context = context;
    this.#elements = new ElementFactory(ownerDocument);
    const elements = this.#elements;
    const onShowExample = options.onShowExample;
    this.#newDiagram = this.#button("primary", messages.newDiagram, () => options.onNewDiagram());
    this.element = elements.create(
      "section",
      { class: "cd-shell-empty-state", "data-chrome": "empty-state", "aria-labelledby": titleId },
      // Dragging the mark would start an image drag that some browsers carry as a file.
      elements.create("img", {
        class: "cd-shell-empty-state-mark",
        src: options.komet,
        width: KOMET_SIZE,
        height: KOMET_SIZE,
        alt: "",
        draggable: "false",
      }),
      elements.create("h1", { class: "cd-shell-empty-state-title", id: titleId }, options.title),
      elements.create("p", { class: "cd-shell-empty-state-text" }, options.text),
      elements.create(
        "div",
        { class: "cd-shell-empty-state-actions" },
        this.#newDiagram,
        onShowExample && this.#button("ghost", messages.showExample, () => onShowExample()),
      ),
      this.#hintParagraph(),
    );
    this.element.hidden = true;
    // The static card was there at the first paint: this one continues it instead of rising in again.
    if (WebEmptyState.#removePrerenderedStart(ownerDocument)) {
      this.element.setAttribute(CONTINUES_PRERENDERED_ATTRIBUTE, "");
    }
  }

  isShown(): boolean {
    return !this.element.hidden;
  }

  setShown(shown: boolean): void {
    this.element.hidden = !shown;
    // Once the card goes, the next start screen rises in as usual.
    if (!shown) this.element.removeAttribute(CONTINUES_PRERENDERED_ATTRIBUTE);
  }

  focus(): void {
    this.#newDiagram.focus({ preventScroll: true });
  }

  destroy(): void {
    this.element.remove();
  }

  /**
   * Takes the static start screen of index.html (`webStartMarkup`, its script included) out of the
   * page; whether there was one. The web host owns its document, so the page holds at most this one.
   */
  static #removePrerenderedStart(ownerDocument: Document): boolean {
    const prerendered = [...ownerDocument.querySelectorAll(`[${PRERENDERED_ATTRIBUTE}]`)];
    for (const element of prerendered) element.remove();
    return prerendered.length > 0;
  }

  #button(variant: "primary" | "ghost", label: string, run: () => void): HTMLButtonElement {
    const element = this.#elements.create(
      "button",
      { type: "button", class: "cd-shell-button", "data-variant": variant },
      label,
    );
    element.addEventListener("click", () => {
      this.#context.onLeave();
      run();
    });
    return element;
  }

  #hintParagraph(): HTMLElement | undefined {
    const { messages, dropHint, open } = this.#context;
    const elements = this.#elements;
    const hasDropHint = dropHint !== undefined && dropHint !== "";
    if (!hasDropHint && !open) return undefined;
    const paragraph = elements.create("p", {
      class: "cd-shell-empty-state-hint",
    });
    if (hasDropHint) paragraph.append(dropHint);
    if (!open) return paragraph;
    const shortcut = open.shortcut?.trim();
    const link = elements.create(
      "button",
      {
        type: "button",
        class: "cd-shell-empty-state-open",
        "aria-keyshortcuts": shortcut ? ariaKeyShortcutsFromLabel(shortcut) : undefined,
        "aria-haspopup": open.dialog ? "dialog" : undefined,
      },
      messages.openFileLink,
    );
    link.addEventListener("click", () => open.onSelect());
    if (hasDropHint) {
      paragraph.append(" ", elements.create("span", { "aria-hidden": "true" }, "·"), " ");
    }
    // The link and its chip wrap as one: a chip alone on a line names no action.
    const openItem = elements.create("span", { class: "cd-shell-empty-state-open-item" }, link);
    if (shortcut) {
      openItem.append(
        " ",
        elements.create(
          "kbd",
          { class: "cd-shell-empty-state-key", "aria-hidden": "true" },
          shortcut,
        ),
      );
    }
    paragraph.append(openItem);
    return paragraph;
  }
}
