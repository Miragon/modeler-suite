/**
 * A sweep to a free slot. It steps past what covers a slot, however wide that
 * is, where the kit's Rectangle.sweep keeps one stride.
 */
import { type Rect, Rectangle, SWEEP_TRIES } from "@miragon/modeler-operations";

import { BOUND } from "./bounds.js";
import { Box } from "./box.js";

export type Direction = "right" | "left" | "down" | "up";

/** `swept`: whether the sweep had to leave its first slot */
export interface FreeSlot {
  readonly rect: Rect;
  readonly swept: boolean;
}

export class Sweep {
  readonly #covering: (slot: Rect) => readonly Rect[];
  readonly #tries: number;

  /** `covering`: the boxes that take a slot, none where it is free; `tries`: how many slots it looks at */
  constructor(covering: (slot: Rect) => readonly Rect[], tries: number = SWEEP_TRIES) {
    this.#covering = covering;
    this.#tries = tries;
  }

  /**
   * `start`, or the first free slot after it toward `direction`, each `gap` past
   * the far edge of what covered the one before. Undefined where the tries run
   * out or a slot leaves the engine's bounds: each next one lies further out.
   */
  from(start: Rect, direction: Direction, gap: number): FreeSlot | undefined {
    let rect = start;
    for (let i = 0; i < this.#tries; i++) {
      if (!new Rectangle(rect).within(BOUND)) return undefined;
      const covering = this.#covering(rect);
      if (covering.length === 0) return { rect, swept: i > 0 };
      rect = Sweep.#past(covering, rect, direction, gap);
    }
    return undefined;
  }

  /** `slot` moved just past everything that covers it */
  static #past(covering: readonly Rect[], slot: Rect, direction: Direction, gap: number): Rect {
    const { x, y, right, bottom } = Box.around(covering)!;
    switch (direction) {
      case "right":
        return { ...slot, x: Math.round(right + gap) };
      case "left":
        return { ...slot, x: Math.round(x - gap - slot.width) };
      case "down":
        return { ...slot, y: Math.round(bottom + gap) };
      case "up":
        return { ...slot, y: Math.round(y - gap - slot.height) };
    }
  }
}
