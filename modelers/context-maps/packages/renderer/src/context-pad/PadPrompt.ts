import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Scheduler from "diagram-js/lib/features/scheduler/Scheduler";
import { isImeCompositionKey, isKeyOnHiddenTarget } from "@miragon/modeler-diagram-js";
import { MENU_GAP } from "./PadMenus.js";

/** What a prompt edits: its text, how it is labelled and where a commit goes. */
export interface PadPromptConfig {
  readonly value: string;
  readonly placeholder: string;
  readonly label: string;
  readonly multiline?: boolean;
  onCommit(value: string): void;
}

/** An input card beside the clicked pad entry, for the free-text properties. */
export class PadPrompt {
  readonly #canvas: Canvas;
  readonly #eventBus: EventBus;
  readonly #scheduler: Scheduler;
  #active?: { cancel(): void };

  constructor(canvas: Canvas, eventBus: EventBus, scheduler: Scheduler) {
    this.#canvas = canvas;
    this.#eventBus = eventBus;
    this.#scheduler = scheduler;
  }

  /** Closes an open prompt without saving it. */
  cancel(): void {
    this.#active?.cancel();
  }

  open(event: Event, config: PadPromptConfig): void {
    this.#active?.cancel();
    const anchor = ((event as { delegateTarget?: EventTarget }).delegateTarget ??
      event.target) as HTMLElement;

    const card = document.createElement("div");
    card.className = "cm-pad-prompt";

    const field = document.createElement(config.multiline ? "textarea" : "input") as
      HTMLInputElement | HTMLTextAreaElement;
    field.className = "cm-pad-prompt__field";
    field.value = config.value;
    field.placeholder = config.placeholder;
    field.setAttribute("aria-label", config.label);
    if (field instanceof HTMLTextAreaElement) field.rows = 4;
    card.appendChild(field);

    if (config.multiline) {
      const hint = document.createElement("div");
      hint.className = "cm-pad-prompt__hint";
      hint.textContent = "Esc to cancel · ⌘/Ctrl+Enter to save";
      card.appendChild(hint);
    }

    this.#canvas.getContainer().appendChild(card);
    PadPrompt.#placeBeside(card, anchor);
    field.focus();
    if (field instanceof HTMLTextAreaElement) {
      // Selected text would go with the first keystroke.
      field.setSelectionRange(field.value.length, field.value.length);
    } else {
      field.select();
    }

    // A view change may be the host's, so the card follows its entry instead of committing.
    const followPad = (): void => {
      void this.#scheduler.schedule(() => {
        if (anchor.isConnected) PadPrompt.#placeBeside(card, anchor);
      }, "cmContextPad#placePrompt");
    };
    this.#eventBus.on("canvas.viewbox.changed", 200, followPad);

    let done = false;
    const cleanup = (): void => {
      if (done) return;
      done = true;
      this.#eventBus.off("canvas.viewbox.changed", followPad);
      this.#scheduler.cancel("cmContextPad#placePrompt");
      card.remove();
      this.#active = undefined;
      (this.#canvas as { restoreFocus?: () => void }).restoreFocus?.();
    };
    const commit = (): void => {
      if (done) return;
      const value = field.value.trim();
      const changed = value !== config.value.trim();
      cleanup();
      if (changed) config.onCommit(value);
    };
    field.addEventListener("keydown", (event: Event) => {
      const keyEvent = event as KeyboardEvent;
      if (isImeCompositionKey(keyEvent) || isKeyOnHiddenTarget(keyEvent)) return;
      if (keyEvent.key === "Escape") {
        keyEvent.preventDefault();
        keyEvent.stopPropagation();
        cleanup();
      } else if (
        keyEvent.key === "Enter" &&
        (!config.multiline || keyEvent.ctrlKey || keyEvent.metaKey)
      ) {
        keyEvent.preventDefault();
        commit();
      }
    });
    field.addEventListener("blur", commit);
    this.#active = { cancel: cleanup };
  }

  static #placeBeside(card: HTMLElement, anchor: HTMLElement): void {
    const bounds = anchor.getBoundingClientRect();
    card.style.left = `${bounds.right + MENU_GAP}px`;
    card.style.top = `${bounds.top}px`;
    const cardBounds = card.getBoundingClientRect();
    const margin = 8;
    if (cardBounds.right > window.innerWidth - margin) {
      card.style.left = `${Math.max(margin, bounds.left - cardBounds.width - MENU_GAP)}px`;
    }
    if (cardBounds.bottom > window.innerHeight - margin) {
      card.style.top = `${Math.max(margin, window.innerHeight - margin - cardBounds.height)}px`;
    }
  }
}
