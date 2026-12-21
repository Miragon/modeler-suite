/**
 * A board session of the contract factory that was never attached: no host element, no canvas.
 * The parts of the factory (view.ts, elements.ts) take it in their tests.
 */
import type { BoardSession } from "../../src/collaborative/view.js";

/** a board that was never attached: no host element, no canvas */
export function session(): BoardSession {
  return {
    flow: null,
    view: { x: 0, y: 0, zoom: 1 },
    host: null,
    element: null,
    root: null,
    destroyed: false,
    lastText: "",
  };
}

/** all a fit reads of the element a board is attached to */
export const box = (clientWidth: number, clientHeight: number): Element =>
  ({ clientWidth, clientHeight }) as Element;
