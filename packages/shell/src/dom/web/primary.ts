import { SHELL, type PrimaryWidths, type ShellMessages } from "../../core/index.js";
import { ElementFactory } from "../element.js";
import { Activation } from "../activation.js";
import { iconElement } from "../icons.js";
import type { TooltipController } from "../tooltip.js";
import type { PrimaryActionHandle, PrimaryActionOptions } from "../types.js";

export interface PrimaryActionContext {
  ownerDocument: Document;
  messages: ShellMessages;
  tooltip: TooltipController;
  options: PrimaryActionOptions;
  /** After a pointer click on the button: hands the focus to the canvas (guide §5.7, §5.8). */
  focusCanvas(): void;
}

/** On the button while it shows its icon only: the stylesheet's 40 × 40 (the root mirrors it as `data-primary`). */
const COLLAPSED_ATTRIBUTE = "data-collapsed";

/**
 * The web app's primary action button.
 */
export class WebPrimaryAction implements PrimaryActionHandle {
  readonly element: HTMLButtonElement;
  readonly #label: string;
  readonly #labelElement: HTMLElement;
  readonly #detachTooltip: () => void;
  #collapsed = false;
  #disabled = false;
  #labelledWidth: number | undefined;

  /**
   * `<button type="button" class="cd-shell-primary cd-shell-button" data-variant="primary"
   * data-chrome="primary" aria-label="Share">` with the 16px icon and `<span
   * class="cd-shell-primary-label">` (guide §5.7): 40px high at `top: 12px; right: 12px`, layer 30,
   * blue (`dom/buttons.css`), hover lift. Collapsed: 40 × 40, label hidden, chrome tooltip with the
   * label (no `aria-describedby`, it repeats the name). `disabled()` → `aria-disabled`, no action.
   */
  constructor(private readonly context: PrimaryActionContext) {
    const { messages, tooltip, options } = context;
    const elements = new ElementFactory(context.ownerDocument);
    const label = options.label ?? messages.share;
    this.#label = label;
    this.#labelElement = elements.create("span", { class: "cd-shell-primary-label" }, label);
    this.element = elements.create(
      "button",
      {
        type: "button",
        class: "cd-shell-primary cd-shell-button",
        "data-variant": "primary",
        "data-chrome": "primary",
        "aria-label": label,
      },
      iconElement(options.icon ?? "share-2"),
      this.#labelElement,
    );
    this.element.addEventListener("click", this.#onClick);
    this.#detachTooltip = tooltip.attach(this.element, () =>
      this.#collapsed ? { label: this.#label } : null,
    );
    this.#readDisabled();
  }

  isCollapsed(): boolean {
    return this.#collapsed;
  }

  refresh(): void {
    this.#readDisabled();
    this.#labelledWidth = undefined;
  }

  /**
   * Border-box widths with and without the label for `decideTopRow`, measured also while the label
   * is collapsed (the label's width does not change with the state), cached until `refresh()`.
   */
  widths(): PrimaryWidths {
    // Measured fresh while the label shows (a late web font widens it), from the cache while collapsed.
    if (!this.#collapsed || this.#labelledWidth === undefined) {
      const measured = this.#measureLabelledWidth();
      if (measured > 0) this.#labelledWidth = measured;
    }
    return { withLabel: this.#labelledWidth ?? 0, iconOnly: SHELL.row };
  }

  /** Icon only (`true`) or icon and label; the `aria-label` stays, the tooltip shows only while collapsed. */
  setCollapsed(next: boolean): void {
    if (next === this.#collapsed) return;
    this.#collapsed = next;
    this.#showCollapsed(next);
    // An expanded button names itself; a tooltip still showing for it would only repeat the label.
    if (!next && this.#isEngaged()) this.context.tooltip.hide();
  }

  destroy(): void {
    this.#detachTooltip();
    this.element.removeEventListener("click", this.#onClick);
    this.element.remove();
  }

  readonly #onClick = (event: MouseEvent): void => {
    // Before onSelect, so a dialog it opens gives the focus back to the canvas. Enter and Space
    // (detail 0) keep the keyboard user on the button.
    if (new Activation(event).byPointer()) this.context.focusCanvas();
    if (this.#disabled) {
      event.preventDefault();
      return;
    }
    this.context.options.onSelect();
  };

  #readDisabled(): void {
    this.#disabled = this.context.options.disabled?.() ?? false;
    ElementFactory.toggleAttribute(this.element, "aria-disabled", this.#disabled ? "true" : null);
  }

  #showCollapsed(state: boolean): void {
    this.#labelElement.hidden = state;
    ElementFactory.toggleAttribute(this.element, COLLAPSED_ATTRIBUTE, state ? "" : null);
  }

  /** The labelled width; while collapsed the label shows for one synchronous layout, never painted. */
  #measureLabelledWidth(): number {
    if (!this.#collapsed) return this.element.offsetWidth;
    this.#showCollapsed(false);
    const width = this.element.offsetWidth;
    this.#showCollapsed(true);
    return width;
  }

  #isEngaged(): boolean {
    if (this.context.ownerDocument.activeElement === this.element) return true;
    try {
      return this.element.matches(":hover");
    } catch {
      return false;
    }
  }
}
