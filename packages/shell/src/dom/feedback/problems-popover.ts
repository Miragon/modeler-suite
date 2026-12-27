import { KeyPress, type ProblemItem, type ShellMessages } from "../../core/index.js";
import { ElementFactory } from "../element.js";
import { iconElement } from "../icons.js";
import { ShellKeys } from "../keys.js";

export interface ProblemsPopoverContext {
  ownerDocument: Document;
  /** The shell root: outside clicks and the window's blur close the popover, as the menu does. */
  root: HTMLElement;
  /** The shell's layer (40): the popover lives there, like the dropdown. */
  layer: HTMLElement;
  /** The pill, its trigger: gets `aria-haspopup="dialog"`, `aria-expanded` and `aria-controls`. */
  pill: HTMLButtonElement;
  /** `cd-shell-problems-N` on the popover. */
  id: string;
  /** `cd-shell-problems-title-N` on its title. */
  titleId: string;
  messages: ShellMessages;
  onSelectItem?: ((item: ProblemItem) => void) | undefined;
}

export interface ProblemsPopover {
  /** The `<div data-chrome="problems-popover" role="dialog">`. */
  readonly element: HTMLElement;
  isOpen(): boolean;
  /** Open (focus on the first row, else the popover) or close (focus back to the pill). */
  toggle(): void;
  open(): void;
  close(options?: { restoreFocus?: boolean | undefined }): void;
  /** The rows; while open the list re-renders and keeps the focused row. */
  setItems(items: readonly ProblemItem[]): void;
  destroy(): void;
}

interface Row {
  /** The same problem across `setItems`, so a re-render keeps the focus on it. */
  key: string;
  /** A `<button>` for a row with an element, else a `<div tabindex="-1">`. */
  element: HTMLElement;
}

const PILL_ATTRIBUTES = ["aria-haspopup", "aria-expanded", "aria-controls"] as const;

/**
 * The list of problems that opens from the problems pill.
 *
 * The web app's problems list (guide §5.10): a popover above the pill, left-aligned with it
 * (`left: 12px`, its bottom 8px above the pill's top), `role="dialog"` without `aria-modal`,
 * `aria-labelledby` its title `messages.problemsTitle` (13px/600); opaque `--cd-ui-flaeche-hoch`,
 * 1px `--cd-ui-linie`, radius `md`, `shadow-3`, `min(320px, 100cqw − 24px)` wide, at most 320px
 * high with a scrolling list; pop-in 150ms from `translateY(4px)`. A row is at least 36px: the 16px
 * icon of the pill (`circle-x` in `--cd-ui-danger`, `triangle-alert` in `--cd-ui-warning`), the
 * message 13px `--cd-ui-text`, below it the location 13px `--cd-ui-text-leise`. Rows with an
 * `elementId` are buttons: a click closes the popover, returns the focus to the canvas and then
 * calls `onSelectItem(item)`; rows without one are text that still takes the focus (`tabindex="-1"`),
 * so the keyboard reads every row. ↑/↓/Home/End move between all rows and scroll the focused one
 * into the list; Enter and Space act only on a row button. Escape (the popover's own handler) and
 * Tab out close it with the focus back on the pill (Tab then moves on from the pill, Shift+Tab stays
 * on it); an outside `pointerdown` (capture) and the window's blur close it without moving the
 * focus. The zoom keys keep working (not modal).
 */
export class ShellProblemsPopover implements ProblemsPopover {
  readonly element: HTMLElement;
  readonly #context: ProblemsPopoverContext;
  readonly #elements: ElementFactory;
  readonly #list: HTMLElement;
  #items: readonly ProblemItem[] = [];
  #rows: Row[] = [];
  #destroyed = false;

  constructor(context: ProblemsPopoverContext) {
    const { ownerDocument, layer, pill, id, titleId, messages } = context;
    this.#context = context;
    const elements = (this.#elements = new ElementFactory(ownerDocument));
    this.#list = elements.create("ul", {
      class: "cd-shell-problems-list",
      role: "list",
    });
    this.element = elements.create(
      "div",
      {
        class: "cd-shell-problems-popover",
        "data-chrome": "problems-popover",
        role: "dialog",
        id,
        "aria-labelledby": titleId,
        tabindex: "-1",
      },
      elements.create(
        "h2",
        { class: "cd-shell-problems-popover-title", id: titleId },
        messages.problemsTitle,
      ),
      this.#list,
    );
    this.element.hidden = true;
    layer.append(this.element);

    pill.setAttribute("aria-haspopup", "dialog");
    pill.setAttribute("aria-expanded", "false");
    pill.setAttribute("aria-controls", id);
    this.element.addEventListener("keydown", (event) => this.#onKeydown(event));
  }

  isOpen(): boolean {
    return !this.element.hidden;
  }

  toggle(): void {
    if (this.isOpen()) this.close({ restoreFocus: true });
    else this.open();
  }

  open(): void {
    if (this.#destroyed || this.isOpen()) return;
    const { ownerDocument, pill } = this.#context;
    this.element.hidden = false;
    pill.setAttribute("aria-expanded", "true");
    // Capture phase: diagram-js stops pointer events on palette, context pad and canvas.
    ownerDocument.addEventListener("pointerdown", this.#onOutsidePointerDown, true);
    ownerDocument.defaultView?.addEventListener("blur", this.#onWindowBlur);
    this.#list.scrollTop = 0;
    const first = this.#rows[0];
    if (first) this.#focusRowElement(first.element);
    else this.element.focus({ preventScroll: true });
  }

  close(options: { restoreFocus?: boolean | undefined } = {}): void {
    if (!this.isOpen()) return;
    const { ownerDocument, pill } = this.#context;
    this.element.hidden = true;
    pill.setAttribute("aria-expanded", "false");
    ownerDocument.removeEventListener("pointerdown", this.#onOutsidePointerDown, true);
    ownerDocument.defaultView?.removeEventListener("blur", this.#onWindowBlur);
    if (options.restoreFocus && !pill.hidden) pill.focus({ preventScroll: true });
  }

  setItems(next: readonly ProblemItem[]): void {
    this.#items = next;
    if (!this.#destroyed) this.#render();
  }

  destroy(): void {
    if (this.#destroyed) return;
    this.close();
    this.#destroyed = true;
    for (const name of PILL_ATTRIBUTES) this.#context.pill.removeAttribute(name);
    this.element.remove();
  }

  static #isPrintable(event: KeyboardEvent): boolean {
    return (
      event.key.length === 1 &&
      /\S/.test(event.key) &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    );
  }

  #rowElement(item: ProblemItem): HTMLElement {
    const elements = this.#elements;
    const severity = item.severity === "error" ? "error" : "warning";
    const parts = [
      // The shape and colour of the icon carry the severity on screen, its name for screen readers.
      elements.create(
        "span",
        {
          class: "cd-shell-problem-icon",
          role: "img",
          "aria-label": this.#context.messages.problemSeverity(severity),
        },
        iconElement(severity === "error" ? "circle-x" : "triangle-alert"),
      ),
      elements.create("span", { class: "cd-shell-problem-message" }, item.message),
      item.location
        ? elements.create("span", { class: "cd-shell-problem-location" }, item.location)
        : undefined,
    ];
    const attributes = { class: "cd-shell-problem", "data-severity": severity };
    if (!item.elementId) {
      const text = elements.create("div", { ...attributes, tabindex: "-1" }, ...parts);
      this.#rows.push({ key: ShellProblemsPopover.#keyOf(item), element: text });
      return text;
    }
    const button = elements.create("button", { type: "button", ...attributes }, ...parts);
    button.addEventListener("click", () => this.#select(item));
    this.#rows.push({ key: ShellProblemsPopover.#keyOf(item), element: button });
    return button;
  }

  #focusedRowIndex(): number {
    const active = this.#context.ownerDocument.activeElement;
    return this.#rows.findIndex((row) => row.element === active);
  }

  #render(): void {
    const focusedIndex = this.#focusedRowIndex();
    const focusedKey = this.#rows[focusedIndex]?.key;
    this.#rows = [];
    this.#list.replaceChildren(
      ...this.#items.map((item) => this.#elements.create("li", {}, this.#rowElement(item))),
    );
    if (focusedKey === undefined || !this.isOpen()) return;
    const rows = this.#rows;
    const kept =
      rows.find((row) => row.key === focusedKey) ?? rows[Math.min(focusedIndex, rows.length - 1)];
    if (kept) this.#focusRowElement(kept.element);
    else this.element.focus({ preventScroll: true });
  }

  // Scrolls only the list: `focus()` and `scrollIntoView()` would also scroll the shell root.
  #revealInList(row: HTMLElement): void {
    const list = this.#list;
    const rowBox = row.getBoundingClientRect();
    const listBox = list.getBoundingClientRect();
    if (rowBox.top < listBox.top) list.scrollTop -= listBox.top - rowBox.top;
    else if (rowBox.bottom > listBox.bottom) list.scrollTop += rowBox.bottom - listBox.bottom;
  }

  #focusRowElement(row: HTMLElement): void {
    row.focus({ preventScroll: true });
    this.#revealInList(row);
  }

  #select(item: ProblemItem): void {
    const { root, ownerDocument, pill } = this.#context;
    this.close();
    ShellProblemsPopover.#focusCanvas(root, ownerDocument, pill);
    this.#context.onSelectItem?.(item);
  }

  #focusRow(index: number): void {
    const rows = this.#rows;
    if (rows.length === 0) return;
    const row = rows[(index + rows.length) % rows.length];
    if (row) this.#focusRowElement(row.element);
  }

  readonly #onOutsidePointerDown = (event: PointerEvent): void => {
    const target = event.target as Node | null;
    if (target && (this.element.contains(target) || this.#context.pill.contains(target))) return;
    this.close();
  };

  // The focus left the document (another window, an iframe of the host page): from the user's
  // view a click outside, so the popover closes without moving the focus.
  readonly #onWindowBlur = (): void => this.close();

  #onKeydown(event: KeyboardEvent): void {
    // Zoom and fit keys still act with the popover open; the shell's key listener runs them.
    if (KeyPress.of(event).chromeKey()) return;
    const rows = this.#rows;
    const index = this.#focusedRowIndex();
    switch (event.key) {
      case "Escape":
        ShellProblemsPopover.#consume(event);
        this.close({ restoreFocus: true });
        new ShellKeys(this.#context.ownerDocument).stopEscapeKeyup();
        return;
      case "Tab": {
        // Without a row the popover itself holds the focus and is first and last at once.
        const first = index <= 0;
        const last = rows.length === 0 || index === rows.length - 1;
        if (event.shiftKey && first) {
          ShellProblemsPopover.#consume(event);
          this.close({ restoreFocus: true });
        } else if (!event.shiftKey && last) {
          // The browser's Tab runs after this handler from the pill, so it moves on to what follows it.
          event.stopPropagation();
          this.close({ restoreFocus: true });
        }
        return;
      }
      case "ArrowDown":
        this.#focusRow(index + 1);
        break;
      case "ArrowUp":
        this.#focusRow(index < 0 ? rows.length - 1 : index - 1);
        break;
      case "Home":
        this.#focusRow(0);
        break;
      case "End":
        this.#focusRow(rows.length - 1);
        break;
      case "Enter":
      case " ":
      case "Delete":
      case "Backspace":
        // A row button's native click handles Enter and Space; nothing else may act on these keys.
        event.stopPropagation();
        return;
      default:
        if (ShellProblemsPopover.#isPrintable(event)) event.stopPropagation();
        return;
    }
    ShellProblemsPopover.#consume(event);
  }

  static #keyOf(item: ProblemItem): string {
    return `${item.elementId ?? ""}\u0000${item.severity}\u0000${item.message}`;
  }

  // Keys typed in the list stop here, like the menu's: a modeler's keyboard on document (Event
  // Storming deletes the selection on Delete) must never act on them.
  static #consume(event: KeyboardEvent): void {
    event.preventDefault();
    event.stopPropagation();
  }

  static #focusCanvas(root: HTMLElement, ownerDocument: Document, pill: HTMLElement): void {
    const canvas = root.querySelector<HTMLElement | SVGElement>(".cd-shell-canvas svg[tabindex]");
    canvas?.focus({ preventScroll: true });
    if ((!canvas || ownerDocument.activeElement !== canvas) && !pill.hidden)
      pill.focus({ preventScroll: true });
  }
}
