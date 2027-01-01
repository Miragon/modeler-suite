import type EventBus from "diagram-js/lib/core/EventBus";

/** diagram-js leaves the wheel to an element of this class and what it holds. */
const OWNS_THE_WHEEL = "djs-scrollable";

/**
 * Lets the wheel scroll a context pad that holds more icons than it shows (its height is the
 * stylesheet's); over any other pad it moves the canvas, as it does beside it.
 */
export default class StoryContextPadScroll {
  static $inject = ["eventBus"];

  constructor(eventBus: EventBus) {
    eventBus.on("contextPad.open", ({ current }: { current: { html: HTMLElement } }) => {
      const { html } = current;
      html.classList.toggle(OWNS_THE_WHEEL, html.scrollHeight > html.clientHeight);
    });
  }
}
