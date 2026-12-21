import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import { isKeyOnHiddenTarget, isRendered, isUnhandledKey } from "@miragon/modeler-diagram-js";

/** Ahead of every other key listener; diagram-js's own run at 1500 at most. */
const GUARD_PRIORITY = 10000;

const ENTRY_TRIGGERS = ["palette.trigger", "contextPad.trigger"];

/**
 * Keys act only while the canvas holds the focus, and leave alone a key a host has handled, an
 * input method's composition and an event without a key. A pointer on a palette or context pad
 * entry takes the focus off the canvas; the canvas takes it back before the action runs, so the
 * next key acts without another click. Enter or Space on an entry leaves the focus where it is.
 */
export default class VcCanvasKeys {
  static $inject = ["eventBus", "canvas"];

  constructor(eventBus: EventBus, canvas: Canvas) {
    eventBus.on("keyboard.keydown", GUARD_PRIORITY, (event: { keyEvent: KeyboardEvent }) =>
      VcCanvasKeys.#isCanvasKey(event.keyEvent, canvas.getContainer()) ? undefined : false,
    );
    eventBus.on(ENTRY_TRIGGERS, (event: { event?: Event }) => {
      const type = event.event?.type;
      const byPointer =
        type === "dragstart" || (type === "click" && VcCanvasKeys.#isPointerClick(event.event));
      if (byPointer) canvas.focus();
      else if (type === "click") canvas.restoreFocus();
    });
  }

  /**
   * A key in an inert or hidden subtree stays the page's: Chromium moves the focus off it only at
   * the next rendering update.
   */
  static #isCanvasKey(event: KeyboardEvent, canvasContainer: HTMLElement): boolean {
    return isUnhandledKey(event) && !isKeyOnHiddenTarget(event) && isRendered(canvasContainer);
  }

  /** Enter or Space on an entry dispatches a click without a pointer, so its detail is 0. */
  static #isPointerClick(event: Event | undefined): boolean {
    return ((event as MouseEvent | undefined)?.detail ?? 0) > 0;
  }
}
