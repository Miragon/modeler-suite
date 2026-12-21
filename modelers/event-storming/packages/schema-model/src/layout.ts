/** Pure layout helpers for the free Event Storming canvas (no persistence, no DOM). */

import { CodeUnitOrder } from "./order.js";
import type { BoardElement } from "./types.js";

/**
 * Default framing for an empty board in board pixels. Single source of truth for the
 * renderer's board-bounds service (fitView and SVG export fall back to it when the
 * board has no elements).
 */
export const DEFAULT_BOARD_SIZE = { width: 1080, height: 680 } as const;

type PlacedElement = Pick<BoardElement, "id" | "position">;

/** The order a facilitator reads the board in: left to right, then top to bottom, then by id. */
export class TimelineOrder<T extends PlacedElement> {
  readonly #elements: Iterable<T>;

  constructor(elements: Iterable<T>) {
    this.#elements = elements;
  }

  sorted(): T[] {
    return [...this.#elements].sort(
      (first, second) =>
        first.position.x - second.position.x ||
        first.position.y - second.position.y ||
        CodeUnitOrder.compareIds(first, second),
    );
  }
}
