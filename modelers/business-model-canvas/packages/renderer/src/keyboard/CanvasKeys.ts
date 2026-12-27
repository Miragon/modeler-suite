import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import { isImeCompositionKey, isKeyOnHiddenTarget, isRendered } from "@miragon/modeler-diagram-js";

/** Ahead of every other key listener; diagram-js's own run at 1500 at most. */
const GUARD_PRIORITY = 10000;

/**
 * The canvas leaves alone a key the host has handled, one an input method composes, and one that
 * reaches a canvas made `inert` or hidden: Chromium moves the focus off it only at its next
 * rendering update.
 */
export default class CanvasKeys {
  static $inject = ["eventBus", "canvas"];

  constructor(eventBus: EventBus, canvas: Canvas) {
    eventBus.on("keyboard.keydown", GUARD_PRIORITY, (event: { keyEvent: KeyboardEvent }) =>
      CanvasKeys.#isCanvasKey(event.keyEvent, canvas.getContainer()) ? undefined : false,
    );
  }

  static #isCanvasKey(event: KeyboardEvent, canvasContainer: HTMLElement): boolean {
    return (
      !event.defaultPrevented &&
      !isImeCompositionKey(event) &&
      !isKeyOnHiddenTarget(event) &&
      isRendered(canvasContainer)
    );
  }
}
