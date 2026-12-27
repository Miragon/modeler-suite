import type { Box, Point } from "@miragon/c4-schema-model";

const GRID = 8;

/** One coordinate, rounded as the file and the grid want it. */
export class Coordinate {
  readonly #value: number;

  constructor(value: number) {
    this.#value = value;
  }

  /** Positions in the file are integers rounded half away from zero (SPEC 3.6). */
  rounded(): number {
    return Coordinate.#positiveZero(Math.sign(this.#value) * Math.round(Math.abs(this.#value)));
  }

  onGrid(): number {
    return Coordinate.#positiveZero(new Coordinate(this.#value / GRID).rounded() * GRID);
  }

  ceiledToGrid(): number {
    return Coordinate.#positiveZero(Math.ceil(this.#value / GRID) * GRID);
  }

  flooredToGrid(): number {
    return Coordinate.#positiveZero(Math.floor(this.#value / GRID) * GRID);
  }

  /** `-0` would survive into the boxes and make two equal geometries compare unequal under `Object.is`. */
  static #positiveZero(value: number): number {
    return value === 0 ? 0 : value;
  }
}

/** The points a line runs through. */
export class Polyline {
  readonly #points: readonly Point[];

  constructor(points: readonly Point[]) {
    this.#points = points;
  }

  pointAlong(fraction: number): Point {
    const points = this.#points;
    const first = points[0];
    if (!first) return { x: 0, y: 0 };
    let total = 0;
    for (let index = 1; index < points.length; index++) {
      total += Polyline.distance(points[index - 1] ?? first, points[index] ?? first);
    }
    let remaining = total * fraction;
    for (let index = 1; index < points.length; index++) {
      const from = points[index - 1] ?? first;
      const to = points[index] ?? first;
      const length = Polyline.distance(from, to);
      if (length > 0 && remaining <= length) {
        const ratio = remaining / length;
        return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
      }
      remaining -= length;
    }
    return points[points.length - 1] ?? first;
  }

  static distance(from: Point, to: Point): number {
    return Math.hypot(to.x - from.x, to.y - from.y);
  }
}

export class Rect {
  constructor(private readonly box: Box) {}

  static unionOf(boxes: Iterable<Box | undefined>): Box | undefined {
    let left = Number.POSITIVE_INFINITY;
    let top = Number.POSITIVE_INFINITY;
    let farRight = Number.NEGATIVE_INFINITY;
    let farBottom = Number.NEGATIVE_INFINITY;
    for (const box of boxes) {
      if (!box) continue;
      left = Math.min(left, box.x);
      top = Math.min(top, box.y);
      farRight = Math.max(farRight, new Rect(box).right());
      farBottom = Math.max(farBottom, new Rect(box).bottom());
    }
    if (left === Number.POSITIVE_INFINITY) return undefined;
    return { x: left, y: top, width: farRight - left, height: farBottom - top };
  }

  /**
   * Whether the segment from `from` to `to` runs through this box widened by `clearance` on every
   * side; a segment that only touches the widened box's edge does not.
   */
  crossedBy(from: Point, to: Point, clearance = 0): boolean {
    const box = this.box;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    let enter = 0;
    let leave = 1;
    const sides: readonly (readonly [number, number])[] = [
      [-dx, from.x - (box.x - clearance)],
      [dx, this.right() + clearance - from.x],
      [-dy, from.y - (box.y - clearance)],
      [dy, this.bottom() + clearance - from.y],
    ];
    for (const [direction, room] of sides) {
      if (direction === 0) {
        if (room <= 0) return false;
        continue;
      }
      const at = room / direction;
      if (direction < 0) enter = Math.max(enter, at);
      else leave = Math.min(leave, at);
      if (enter >= leave) return false;
    }
    return true;
  }

  right(): number {
    return this.box.x + this.box.width;
  }

  bottom(): number {
    return this.box.y + this.box.height;
  }

  centre(): Point {
    return { x: this.box.x + this.box.width / 2, y: this.box.y + this.box.height / 2 };
  }

  /** Whether this box lies inside the window, its edges included. */
  within(window: Box): boolean {
    return (
      this.box.x >= window.x &&
      this.box.y >= window.y &&
      this.right() <= new Rect(window).right() &&
      this.bottom() <= new Rect(window).bottom()
    );
  }

  /** The box comes within `margin` of the frame's edge, from outside or from inside. */
  nearEdgeOf(frame: Box, margin: number): boolean {
    if (!this.overlaps(frame, margin)) return false;
    return !(
      this.box.x >= frame.x + margin &&
      this.box.y >= frame.y + margin &&
      this.right() <= new Rect(frame).right() - margin &&
      this.bottom() <= new Rect(frame).bottom() - margin
    );
  }

  /** Touching edges do not overlap; `clearance` widens this box on every side before the test. */
  overlaps(second: Box, clearance = 0): boolean {
    return (
      this.box.x - clearance < new Rect(second).right() &&
      second.x < this.right() + clearance &&
      this.box.y - clearance < new Rect(second).bottom() &&
      second.y < this.bottom() + clearance
    );
  }

  translated(dx: number, dy: number): Box {
    return {
      x: this.box.x + dx,
      y: this.box.y + dy,
      width: this.box.width,
      height: this.box.height,
    };
  }

  /** Where the line from the box centre toward `target` leaves the box; the centre when `target` lies inside. */
  dockOnBox(target: Point): Point {
    const middle = this.centre();
    const dx = target.x - middle.x;
    const dy = target.y - middle.y;
    const scaleX = dx === 0 ? Number.POSITIVE_INFINITY : this.box.width / 2 / Math.abs(dx);
    const scaleY = dy === 0 ? Number.POSITIVE_INFINITY : this.box.height / 2 / Math.abs(dy);
    const scale = Math.min(scaleX, scaleY);
    if (!(scale < 1)) return middle;
    return { x: middle.x + dx * scale, y: middle.y + dy * scale };
  }

  /** The points a line is drawn through: from this box's outline, along its route, to the destination's. */
  dockedPath(destination: Box, route: readonly Point[]): Point[] {
    const first = route[0] ?? new Rect(destination).centre();
    const last = route[route.length - 1] ?? this.centre();
    return [this.dockOnBox(first), ...route, new Rect(destination).dockOnBox(last)];
  }

  /** The box grown by `sides` on every side and by `below` more at its bottom. */
  outset(sides: number, below: number): Box {
    return {
      x: this.box.x - sides,
      y: this.box.y - sides,
      width: this.box.width + 2 * sides,
      height: this.box.height + 2 * sides + below,
    };
  }
}
