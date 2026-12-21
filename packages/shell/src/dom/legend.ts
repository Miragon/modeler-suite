import type { ShellMessages } from "../core/index.js";
import { ElementFactory } from "./element.js";
import { Activation } from "./activation.js";
import { iconElement } from "./icons.js";
import type { TooltipController } from "./tooltip.js";
import type { LegendHandle, LegendOptions } from "./types.js";

export interface LegendContext {
  ownerDocument: Document;
  messages: ShellMessages;
  tooltip: TooltipController;
  titleId: string;
  options: LegendOptions;
  onChange(open: boolean): void;
  /** Where the focus goes when the close button hides the legend under it or a pointer clicks it. */
  focusAfterClose(): void;
}

/**
 * The legend island of the chrome.
 */
export class ShellLegend implements LegendHandle {
  readonly element: HTMLElement;
  readonly body: HTMLElement;
  #open = false;
  #started = false;
  readonly #detachTooltip: () => void;

  constructor(private readonly context: LegendContext) {
    const { ownerDocument, messages, tooltip, titleId, options } = context;
    const elements = new ElementFactory(ownerDocument);
    const close = elements.create("button", {
      type: "button",
      class: "cd-shell-legend-close",
      "aria-label": messages.closeLegend,
    });
    close.append(iconElement("x"));
    this.body = elements.create("div", { class: "cd-shell-legend-body" });
    this.element = elements.create(
      "section",
      {
        class: "cd-shell-legend cd-shell-island",
        "data-chrome": "legend",
        "aria-labelledby": titleId,
      },
      elements.create(
        "div",
        { class: "cd-shell-legend-header" },
        elements.create("div", { class: "cd-shell-legend-title", id: titleId }, messages.legend),
        close,
      ),
      this.body,
    );
    this.element.hidden = true;
    options.render(this.body);
    this.#detachTooltip = tooltip.attach(close, { label: messages.closeLegend });
    close.addEventListener("click", (event) =>
      this.setOpen(false, new Activation(event).byPointer()),
    );
  }

  isOpen(): boolean {
    return this.#open;
  }

  setOpen(next: boolean, byPointer = false): void {
    if (this.#apply(next, byPointer)) this.context.options.onToggle?.(next);
  }

  toggle(): void {
    this.setOpen(!this.#open);
  }

  /** The start state at mount; never reported through `onToggle`. */
  start(initial: boolean): void {
    if (!this.#started) this.#apply(initial);
  }

  destroy(): void {
    this.#detachTooltip();
    this.element.remove();
  }

  /**
   * `byPointer`: a click with a pointer on the close button, which hands the focus on whether or not
   * the legend holds it. WebKit and Firefox on macOS do not focus a clicked button, so it would stay
   * on `<body>`.
   */
  #apply(next: boolean, byPointer = false): boolean {
    this.#started = true;
    if (next === this.#open) return false;
    this.#open = next;
    this.element.hidden = !next;
    if (!next && (byPointer || this.element.contains(this.context.ownerDocument.activeElement))) {
      this.context.focusAfterClose();
    }
    this.context.onChange(next);
    return true;
  }
}
