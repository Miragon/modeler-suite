import { getIntersections } from "diagram-js/lib/layout/LayoutUtil";
import type { Box, Point } from "@miragon/c4-schema-model";

/** An end of a relationship: its box and, when known, the outline the drawing gives it. */
export interface DockTarget {
  readonly box: Box;
  /** An SVG path in diagram coordinates (`ShapeGeometry.outlinePath`); else it docks on the box. */
  readonly outline?: string | undefined;
}

const OUTLINE_CACHE_LIMIT = 4096;

/** Where lines left drawn outlines: finding the crossing on a path is the costly part of a dock. */
class OutlineDocks {
  readonly #docks = new Map<string, Point | null>();

  dock(outline: string, from: Point, toward: Point): Point | null {
    const key = `${outline}|${from.x},${from.y}|${toward.x},${toward.y}`;
    let docked = this.#docks.get(key);
    if (docked === undefined) {
      docked = Waypoints.lastCrossing(outline, from, toward);
      if (this.#docks.size >= OUTLINE_CACHE_LIMIT) this.#docks.clear();
      this.#docks.set(key, docked);
    }
    return docked;
  }
}

const outlineDocks = new OutlineDocks();

/** A box in diagram coordinates, and what the canvas asks of it. */
export class Rectangle {
  private constructor(private readonly box: Box) {}

  static of(box: Box): Rectangle {
    return new Rectangle(box);
  }

  centre(): Point {
    const { box } = this;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  /** Where the line from the centre towards `toward` leaves the box. */
  exitToward(toward: Point): Point {
    const { box } = this;
    const centre = this.centre();
    const dx = toward.x - centre.x;
    const dy = toward.y - centre.y;
    if (dx === 0 && dy === 0) return centre;
    const alongX = dx === 0 ? Number.POSITIVE_INFINITY : box.width / 2 / Math.abs(dx);
    const alongY = dy === 0 ? Number.POSITIVE_INFINITY : box.height / 2 / Math.abs(dy);
    const scale = Math.min(alongX, alongY);
    return { x: centre.x + dx * scale, y: centre.y + dy * scale };
  }

  /** Whether the two boxes share more than an edge. */
  overlaps(other: Box): boolean {
    const { box } = this;
    return (
      box.x < other.x + other.width &&
      other.x < box.x + box.width &&
      box.y < other.y + other.height &&
      other.y < box.y + box.height
    );
  }

  /** Whether the point lies in the box, on its edges included. */
  contains({ x, y }: Point): boolean {
    const { box } = this;
    return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
  }

  /** Whether `other` lies in the box, on its edges included. */
  encloses(other: Box): boolean {
    return (
      this.contains(other) && this.contains({ x: other.x + other.width, y: other.y + other.height })
    );
  }

  equals(other: Box): boolean {
    const { box } = this;
    return (
      box.x === other.x &&
      box.y === other.y &&
      box.width === other.width &&
      box.height === other.height
    );
  }

  /**
   * How far to pan so `other` shows inside this area: nothing while it does, else so far that it
   * sits in the area's middle, clear of the edges where the host's chrome may open (a side
   * inspector).
   */
  panToShow(other: Box): Point {
    if (this.encloses(other)) return { x: 0, y: 0 };
    const middle = this.centre();
    const centre = Rectangle.of(other).centre();
    return { x: centre.x - middle.x, y: centre.y - middle.y };
  }
}

/** The points of a relationship's line, or its vertices between the ends. */
export class Waypoints {
  readonly #points: readonly Point[];

  constructor(points: readonly Point[]) {
    this.#points = points;
  }

  /**
   * Where the line from the box's centre towards `toward` leaves the drawn outline for the last
   * time, so a person docks on its head when the line passes it; on the box when the outline does
   * not cross the line (the point lies inside it) or there is none.
   */
  static dockOn(end: DockTarget, toward: Point): Point {
    const { box, outline } = end;
    if (outline === undefined) return Rectangle.of(box).exitToward(toward);
    const centre = Rectangle.of(box).centre();
    if (centre.x === toward.x && centre.y === toward.y) return centre;
    const docked = outlineDocks.dock(outline, centre, toward);
    return docked ? Waypoints.#copyPoint(docked) : Rectangle.of(box).exitToward(toward);
  }

  static lastCrossing(outline: string, from: Point, toward: Point): Point | null {
    const crossings = getIntersections(outline, `M${from.x},${from.y}L${toward.x},${toward.y}`);
    let last: { x: number; y: number; t2: number } | undefined;
    for (const crossing of crossings) {
      if (!last || crossing.t2 > last.t2) last = crossing;
    }
    return last ? { x: Math.round(last.x), y: Math.round(last.y) } : null;
  }

  /** Straight segments from the source's outline through these vertices to the target's outline. */
  docked(source: Box | DockTarget, target: Box | DockTarget): Point[] {
    const vertices = this.#points;
    const from = Waypoints.#dockTargetOf(source);
    const to = Waypoints.#dockTargetOf(target);
    const first = vertices[0] ?? Rectangle.of(to.box).centre();
    const last = vertices.at(-1) ?? Rectangle.of(from.box).centre();
    return [
      Waypoints.dockOn(from, first),
      ...vertices.map(Waypoints.#copyPoint),
      Waypoints.dockOn(to, last),
    ];
  }

  static #dockTargetOf(end: Box | DockTarget): DockTarget {
    return "box" in end ? end : { box: end };
  }

  static #copyPoint({ x, y }: Point): Point {
    return { x, y };
  }

  /** The points, each a copy. */
  toPoints(): Point[] {
    return this.#points.map(Waypoints.#copyPoint);
  }

  /**
   * The vertices outside every end's box. A vertex inside an end would run the line into that box
   * and back out, so a bendpoint drag's preview and its drop both leave it out.
   */
  outside(ends: readonly Box[]): Waypoints {
    return new Waypoints(
      this.#points
        .filter((vertex) => !ends.some((end) => Rectangle.of(end).contains(vertex)))
        .map(Waypoints.#copyPoint),
    );
  }

  /**
   * The vertices without the bend the layout fans a line out with (a route point the relationship
   * does not store): a bendpoint gesture keeps the points the user placed or moved, and that bend
   * never reaches the file.
   */
  withoutFanBend(
    relationship:
      { readonly vertices: readonly Point[]; readonly route: readonly Point[] } | undefined,
  ): Waypoints {
    if (!relationship || relationship.vertices.length > 0)
      return new Waypoints(this.#points.map(Waypoints.#copyPoint));
    return new Waypoints(
      this.#points
        .filter(({ x, y }) => !relationship.route.some((bend) => bend.x === x && bend.y === y))
        .map(Waypoints.#copyPoint),
    );
  }

  equals(other: readonly Point[]): boolean {
    const left = this.#points;
    return (
      left.length === other.length &&
      left.every((point, index) => point.x === other[index]?.x && point.y === other[index]?.y)
    );
  }
}
