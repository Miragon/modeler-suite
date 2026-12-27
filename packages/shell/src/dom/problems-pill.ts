import { formatNumber, type ShellMessages } from "../core/index.js";
import { ElementFactory } from "./element.js";
import { iconElement } from "./icons.js";
import type { TooltipController } from "./tooltip.js";
import type { ProblemSummary } from "./types.js";

export interface ProblemsContext {
  ownerDocument: Document;
  messages: ShellMessages;
  lang: string;
  tooltip: TooltipController;
  /** The IDE host opens its Problems view, so only there the pill explains itself. */
  showTooltip: boolean;
  /** A click: `ProblemsOptions.onActivate` (IDE host) or the problems popover's toggle (web host). */
  onActivate(): void;
}

/**
 * The problems pill of the chrome.
 */
export class ShellProblemsPill {
  readonly element: HTMLButtonElement;
  readonly #icon: HTMLElement;
  readonly #text: HTMLElement;
  readonly #detachTooltip: (() => void) | undefined;
  #severity: "danger" | "warning" | undefined;

  constructor(private readonly context: ProblemsContext) {
    const { messages, tooltip } = context;
    const elements = new ElementFactory(context.ownerDocument);
    this.#icon = elements.create("span", { class: "cd-shell-problems-icon" });
    this.#text = elements.create("span", { class: "cd-shell-problems-text" });
    this.element = elements.create(
      "button",
      { type: "button", class: "cd-shell-problems cd-shell-island", "data-chrome": "problems" },
      this.#icon,
      this.#text,
    );
    this.element.hidden = true;
    this.element.addEventListener("click", () => context.onActivate());
    this.#detachTooltip = context.showTooltip
      ? tooltip.attach(this.element, { label: messages.showProblems })
      : undefined;
  }

  isShown(): boolean {
    return !this.element.hidden;
  }

  set({ count, errors }: ProblemSummary): void {
    const { messages, lang, tooltip } = this.context;
    const element = this.element;
    const shown = count > 0;
    element.hidden = !shown;
    if (!shown) {
      tooltip.hide();
      return;
    }
    const formattedCount = formatNumber(count, lang);
    this.#text.textContent = messages.problems(count, formattedCount);
    element.setAttribute(
      "aria-label",
      messages.problemsLabel(count, errors, formattedCount, formatNumber(errors, lang)),
    );
    // The shape carries the severity as well, colour is never the only signal (guide §5.10).
    const next = errors > 0 ? "danger" : "warning";
    if (next !== this.#severity) {
      this.#severity = next;
      element.dataset.severity = next;
      this.#icon.replaceChildren(iconElement(next === "danger" ? "circle-x" : "triangle-alert"));
    }
  }

  destroy(): void {
    this.#detachTooltip?.();
    this.element.remove();
  }
}
