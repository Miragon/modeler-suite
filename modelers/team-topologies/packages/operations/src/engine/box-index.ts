/** What lies where: the kit's index for boxes as the format writes them, where one that only meets another does not overlap it. */
import { type Rect, RectIndex } from "@miragon/modeler-operations";

import { Box } from "./box.js";

/** a rect as it was added, and what stands there */
interface Hit<T> {
  readonly rect: Rect;
  readonly value: T;
}

export class BoxIndex<T> {
  readonly #rects = new RectIndex<Hit<T>>();

  add(rect: Rect, value: T): void {
    this.#rects.add(Box.written(rect), { rect, value });
  }

  /** the one added first of those that `rect` overlaps */
  first(rect: Rect): Hit<T> | undefined {
    return this.#rects.first(Box.core(rect))?.value;
  }

  /** all that `rect` overlaps, in the order they were added */
  all(rect: Rect): Hit<T>[] {
    return this.#rects.all(Box.core(rect)).map((hit) => hit.value);
  }
}
