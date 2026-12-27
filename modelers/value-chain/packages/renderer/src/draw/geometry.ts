/**
 * The depth of a step's chevron point and notch: half the height (45° edges, the ARIS look),
 * clamped so narrow steps don't degenerate.
 */
export function notchDepth(width: number, height: number): number {
  return Math.min(height / 2, 0.4 * width);
}

/** Shape-local chevron path for a step of the given size. */
export function chevronPath(width: number, height: number): string {
  return chevronPathAt(0, 0, width, height);
}

/** Absolute chevron path, as consumed by diagram-js outline/cropping via getShapePath. */
export function chevronPathAt(x: number, y: number, width: number, height: number): string {
  const d = notchDepth(width, height);
  const my = y + height / 2;
  return [
    `M${x},${y}`,
    `L${x + width - d},${y}`,
    `L${x + width},${my}`,
    `L${x + width - d},${y + height}`,
    `L${x},${y + height}`,
    `L${x + d},${my}`,
    "Z",
  ].join("");
}

/** Ellipse path (organizational unit), arc-based so cropping intersects exactly. */
export function ellipsePathAt(x: number, y: number, width: number, height: number): string {
  const rx = width / 2;
  const ry = height / 2;
  const cx = x + rx;
  return [
    `M${cx},${y}`,
    `A${rx},${ry} 0 0 1 ${cx},${y + height}`,
    `A${rx},${ry} 0 0 1 ${cx},${y}`,
    "Z",
  ].join("");
}

/** Where a step's chevron and an organizational unit's ellipse of one size lie, and where their labels may. */
export class ShapeGeometry {
  constructor(
    private readonly width: number,
    private readonly height: number,
  ) {}

  /** Horizontal label inset, less than the notch depth: the lines sit where the edges leave room. */
  labelInset(): number {
    const depth = notchDepth(this.width, this.height);
    return Math.max(7, depth - 5);
  }

  /** The shape-local span `[left, right]` a step's chevron covers at the height `y`. */
  chevronSpanAt(y: number): [number, number] | undefined {
    const middle = this.height / 2;
    if (!(middle > 0) || y < 0 || y > this.height) return undefined;
    const depth = notchDepth(this.width, this.height);
    const inset = depth * (1 - Math.abs(y - middle) / middle);
    return [inset, this.width - depth + inset];
  }

  /** The shape-local span `[left, right]` an organizational unit's ellipse covers at the height `y`. */
  ellipseSpanAt(y: number): [number, number] | undefined {
    const radiusX = this.width / 2;
    const radiusY = this.height / 2;
    if (!(radiusY > 0)) return undefined;
    const offset = (y - radiusY) / radiusY;
    if (Math.abs(offset) > 1) return undefined;
    const half = radiusX * Math.sqrt(1 - offset * offset);
    return [radiusX - half, radiusX + half];
  }

  /**
   * Whether the shape covers at least half of a label line's middle: a line across the edge takes
   * the colour of the surface under most of it.
   */
  holdsLine(
    orgUnit: boolean,
    line: { x: number; y: number; width: number; height: number },
  ): boolean {
    const middle = line.y + line.height / 2;
    const span = orgUnit ? this.ellipseSpanAt(middle) : this.chevronSpanAt(middle);
    if (!span) return false;
    const covered = Math.min(line.x + line.width, span[1]) - Math.max(line.x, span[0]);
    return covered * 2 >= line.width;
  }
}
