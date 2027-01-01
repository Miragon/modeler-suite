/** A box on the canvas: an element's, one it may take, or the one around several. */
import {
  type Point,
  type Rect,
  Rectangle,
  type Side,
  type Size,
} from "@miragon/modeler-operations";

/** how far an element went, or an edge of it */
export interface Shift {
  readonly dx: number;
  readonly dy: number;
}

/** half of what two boxes overlap at least, and far more than a sum of their numbers misses */
const HAIR = 0.005;

/**
 * Its right and bottom edges, and the size it has around several, are in the hundredths the
 * format writes: a sum such as x + width can miss one in its last bit, and two boxes that meet
 * would overlap or not by where they stand. A file with more decimals is read as its first
 * write rounds it, position and size each by itself, as the schema model reads it.
 */
export class Box implements Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;

  constructor(rect: Rect) {
    this.x = rect.x;
    this.y = rect.y;
    this.width = rect.width;
    this.height = rect.height;
  }

  /** an element's box */
  static of({ position, size }: { readonly position: Point; readonly size: Size }): Box {
    return new Box({ x: position.x, y: position.y, width: size.width, height: size.height });
  }

  /** the box around `rects`, or undefined for none */
  static around(rects: Iterable<Rect>): Box | undefined {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const r of rects) {
      x0 = Math.min(x0, r.x);
      y0 = Math.min(y0, r.y);
      x1 = Math.max(x1, Box.#end(r.x, r.width));
      y1 = Math.max(y1, Box.#end(r.y, r.height));
    }
    if (x0 === Infinity) return undefined;
    const [width, height] = [Box.hundredths(x1 - x0), Box.hundredths(y1 - y0)];
    return new Box({ x: x0, y: y0, width, height });
  }

  get right(): number {
    return Box.#end(this.x, this.width);
  }

  get bottom(): number {
    return Box.#end(this.y, this.height);
  }

  get position(): Point {
    return { x: this.x, y: this.y };
  }

  get size(): Size {
    return { width: this.width, height: this.height };
  }

  /** in the hundredths the format writes: a sum or a difference may miss one in its last bit, so it is compared as this gives it */
  static hundredths(value: number): number {
    return Math.round(value * 100) / 100;
  }

  /** how far it is from one place to another; the same for two that went alike */
  static shift(from: Point, to: Point): Shift {
    return { dx: Box.hundredths(to.x - from.x), dy: Box.hundredths(to.y - from.y) };
  }

  /** whether the two share some of the canvas: more than an edge */
  overlaps(other: Rect): boolean {
    return new Rectangle(Box.core(this)).overlaps(Box.written(other));
  }

  /** whether the two share some height, wherever they stand across it */
  isLevel(other: Box): boolean {
    return this.y < other.bottom && other.y < this.bottom;
  }

  /** a rect as the format writes it, in hundredths */
  static written({ x, y, width, height }: Rect): Rect {
    const [left, top] = [Box.hundredths(x), Box.hundredths(y)];
    return { x: left, y: top, width: Box.hundredths(width), height: Box.hundredths(height) };
  }

  /** what another rect as written reaches into where the two overlap, and does not where they only meet: the kit compares the bare sums */
  static core(rect: Rect): Rect {
    const { x, y, width, height } = Box.written(rect);
    return { x: x + HAIR, y: y + HAIR, width: width - 2 * HAIR, height: height - 2 * HAIR };
  }

  /** a box of `size` on `side` of it, `gap` away and centred on its other axis: the kit's, but from its far edges in hundredths */
  beside(size: Size, side: Side, gap: number): Rect {
    const beside = new Rectangle(this).beside(size, side, gap);
    if (side === "rightOf") return { ...beside, x: Math.round(this.right + gap) };
    if (side === "below") return { ...beside, y: Math.round(this.bottom + gap) };
    return beside;
  }

  /** where a position and a size end, each as the format writes it */
  static #end(position: number, size: number): number {
    return (Math.round(position * 100) + Math.round(size * 100)) / 100;
  }

  /** whether it is the same place and size */
  is({ x, y, width, height }: Rect): boolean {
    return x === this.x && y === this.y && width === this.width && height === this.height;
  }

  /** the box moved by a distance, which is added to its corner */
  shifted(dx: number, dy: number): Box {
    return new Box({ x: this.x + dx, y: this.y + dy, width: this.width, height: this.height });
  }

  /** the box a distance on, its corner in hundredths */
  movedBy({ dx, dy }: Shift): Box {
    const [x, y] = [Box.hundredths(this.x + dx), Box.hundredths(this.y + dy)];
    return new Box({ x, y, width: this.width, height: this.height });
  }
}
