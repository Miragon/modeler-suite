import type EventBus from "diagram-js/lib/core/EventBus";
import type Canvas from "diagram-js/lib/core/Canvas";

/** egon-core's list of the names the story has already, and the one Enter would take. */
const LIST = ".djs-direct-editing-parent > .autocomplete-items";
const CHOSEN = ".autocomplete-active";
/** diagram-js leaves the wheel to an element of this class; over the list it would move the canvas. */
const OWNS_THE_WHEEL = "djs-scrollable";

/**
 * Keeps the name the arrow keys chose in sight. The stylesheet gives the list a height of its own,
 * and egon-core, which draws the list anew with every letter, scrolls it to nothing. Goes with
 * https://github.com/Miragon/egon-core/issues/501.
 */
export default class StorySuggestions {
  static $inject = ["eventBus", "canvas"];

  readonly #canvas: Canvas;
  readonly #changes = new MutationObserver(() => this.#follow());

  constructor(eventBus: EventBus, canvas: Canvas) {
    this.#canvas = canvas;
    eventBus.on("directEditing.activate", () => this.#watch());
    eventBus.on(["directEditing.complete", "directEditing.cancel", "diagram.destroy"], () =>
      this.#changes.disconnect(),
    );
  }

  #watch(): void {
    this.#changes.disconnect();
    this.#changes.observe(this.#canvas.getContainer(), {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  }

  #follow(): void {
    const list = this.#canvas.getContainer().querySelector<HTMLElement>(LIST);
    if (!list) return;
    if (!list.classList.contains(OWNS_THE_WHEEL)) list.classList.add(OWNS_THE_WHEEL);
    const chosen = list.querySelector<HTMLElement>(CHOSEN);
    if (chosen) StorySuggestions.#reveal(chosen, list);
  }

  /** By hand: `scrollIntoView` would scroll the canvas and the page around the list as well. */
  static #reveal(chosen: HTMLElement, list: HTMLElement): void {
    const shown = list.getBoundingClientRect();
    const { top, bottom } = chosen.getBoundingClientRect();
    if (top < shown.top) list.scrollTop -= shown.top - top;
    else if (bottom > shown.bottom) list.scrollTop += bottom - shown.bottom;
  }
}
