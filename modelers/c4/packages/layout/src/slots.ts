/*
 * The places the search for a free box tries: the slots beside a neighbour and the grid rings
 * around it.
 */
import type { Box, Point, Size } from "@miragon/c4-schema-model";
import { LABEL_SIZE } from "./autoLayout.js";
import { Coordinate, Rect } from "./geometry.js";

/** A relationship's label fits between two neighbours, with this much room on either side. */
export const LABEL_MARGIN = 16;
/** Side by side: the label lies across the gap, so the gap takes its width. */
export const HORIZONTAL_GAP = LABEL_SIZE.width + 2 * LABEL_MARGIN;
/** One above the other: the gap takes the label's height. */
export const VERTICAL_GAP = LABEL_SIZE.height + 2 * LABEL_MARGIN;
/** The grid the search around a neighbour steps on: twice the layout's, so it stays cheap. */
export const SEARCH_STEP = 16;
/** Rings of the search around a neighbour at most: past the content every place is farther. */
const MAX_SEARCH_RINGS = 160;

/** The places a box of one size may take near a neighbour. */
export class ItemSlots {
  readonly #size: Size;

  constructor(size: Size) {
    this.#size = size;
  }

  /** The four slots beside `anchor`, a gap away: right, below, left and above. */
  beside(anchor: Box): Box[] {
    const size = this.#size;
    const middle = new Rect(anchor).centre();
    const alignedX = new Coordinate(middle.x - size.width / 2).onGrid();
    const alignedY = new Coordinate(middle.y - size.height / 2).onGrid();
    return [
      {
        x: new Coordinate(new Rect(anchor).right() + HORIZONTAL_GAP).ceiledToGrid(),
        y: alignedY,
        ...size,
      },
      {
        x: alignedX,
        y: new Coordinate(new Rect(anchor).bottom() + VERTICAL_GAP).ceiledToGrid(),
        ...size,
      },
      {
        x: new Coordinate(anchor.x - HORIZONTAL_GAP - size.width).flooredToGrid(),
        y: alignedY,
        ...size,
      },
      {
        x: alignedX,
        y: new Coordinate(anchor.y - VERTICAL_GAP - size.height).flooredToGrid(),
        ...size,
      },
    ];
  }

  /** How many rings around `start` it takes to reach every edge of `window`. */
  ringsToCover(start: Point, window: Box): number {
    const size = this.#size;
    const reach = Math.max(
      start.x - window.x,
      new Rect(window).right() - (start.x + size.width),
      start.y - window.y,
      new Rect(window).bottom() - (start.y + size.height),
    );
    return Math.min(MAX_SEARCH_RINGS, Math.max(0, Math.ceil(reach / SEARCH_STEP)));
  }

  /** The boxes on the grid ring `ring` around `start`, in the order of `#ringOffsets`. */
  onRing(start: Point, ring: number): Box[] {
    return ItemSlots.#ringOffsets(ring).map(([column, row]) => ({
      x: start.x + column * SEARCH_STEP,
      y: start.y + row * SEARCH_STEP,
      ...this.#size,
    }));
  }

  /**
   * The grid offsets at Chebyshev distance `ring`, nearest first, then right, below, left and above
   * among equals, so the search is deterministic; computed once per ring.
   */
  static #ringOffsets(ring: number): readonly (readonly [number, number])[] {
    const known = RING_OFFSETS[ring];
    if (known) return known;
    const offsets: { offset: readonly [number, number]; length: number; turn: number }[] = [];
    for (let column = -ring; column <= ring; column++) {
      for (let row = -ring; row <= ring; row++) {
        if (Math.max(Math.abs(column), Math.abs(row)) !== ring) continue;
        const angle = Math.atan2(row, column);
        offsets.push({
          offset: [column, row],
          length: Math.hypot(column, row),
          turn: angle < 0 ? angle + 2 * Math.PI : angle,
        });
      }
    }
    const ordered = offsets
      .sort((first, second) => first.length - second.length || first.turn - second.turn)
      .map(({ offset }) => offset);
    RING_OFFSETS[ring] = ordered;
    return ordered;
  }
}

const RING_OFFSETS: (readonly (readonly [number, number])[])[] = [];
