import type { Box, ShapeName, Size } from "@miragon/c4-schema-model";

/** Structurizr shapes v1 draws as another one (SPEC 6.2); the parser reports `shape-substituted`. */
const SUBSTITUTES = {
  Robot: "Person",
  Bucket: "Cylinder",
  Terminal: "Window",
  Shell: "Window",
} as const satisfies Partial<Record<ShapeName, ShapeName>>;

export type DrawnShape = Exclude<ShapeName, keyof typeof SUBSTITUTES>;

interface Margins {
  readonly left: number;
  readonly top: number;
  readonly right?: number;
  readonly bottom?: number;
}

interface Mark {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
}

/** A shape in the coordinates of the box it was laid out in. */
export interface ShapeParts {
  /** Closed silhouettes, filled and stroked in order; the first is the body. */
  readonly bodies: readonly string[];
  /** Lines on the fill (a lid, a title bar, a screen), stroked in the text colour. */
  readonly details: readonly string[];
  /** Small filled marks on the fill (a window's dots), in the text colour. */
  readonly marks: readonly Mark[];
}

/** Where the drill badge sits: its right edge or its centre, and its bottom (SPEC 6.5). */
export interface BadgeSlot {
  readonly align: "right" | "centre";
  readonly x: number;
  readonly bottom: number;
}

export const BADGE_SIZE = 20;
const BAR = 20;
const LID = 14;

/** Room left and right of a centred chip's lower corners, clear of the outline's stroke. */
const BADGE_CLEARANCE = 6;

/**
 * The proportions of each shape's default size (SPEC 6.2), for the 24 px previews of the legend and
 * the palette; the canvas takes its sizes from the scene.
 */
export const PREVIEW_PROPORTIONS: Readonly<Record<DrawnShape, { width: number; height: number }>> =
  {
    Box: { width: 240, height: 160 },
    RoundedBox: { width: 240, height: 160 },
    Person: { width: 216, height: 216 },
    Cylinder: { width: 240, height: 160 },
    Pipe: { width: 240, height: 160 },
    WebBrowser: { width: 240, height: 160 },
    Window: { width: 240, height: 160 },
    MobileDevicePortrait: { width: 160, height: 240 },
    MobileDeviceLandscape: { width: 240, height: 160 },
    Hexagon: { width: 240, height: 208 },
    Folder: { width: 240, height: 160 },
    Component: { width: 240, height: 160 },
    Ellipse: { width: 240, height: 160 },
    Circle: { width: 208, height: 208 },
    Diamond: { width: 216, height: 216 },
  };

export class ShapeGeometry {
  constructor(private readonly shape: DrawnShape) {}

  /** The geometry of the shape a scene element names, a substitute where it draws as another. */
  static ofShape(shape: ShapeName): ShapeGeometry {
    return new ShapeGeometry(ShapeGeometry.drawnShape(shape));
  }

  shapeParts(box: Box): ShapeParts {
    const { x, y, width: w, height: h } = box;
    switch (this.shape) {
      case "Box":
        return ShapeGeometry.#bodies(ShapeGeometry.rectanglePath(box, 2));
      case "RoundedBox":
        return ShapeGeometry.#bodies(ShapeGeometry.rectanglePath(box, 10));
      case "Person": {
        const { headRadius, bodyTop, bodyRadius } = ShapeGeometry.#personMetrics(w, h);
        return ShapeGeometry.#bodies(
          ShapeGeometry.rectanglePath(
            { x, y: y + bodyTop, width: w, height: h - bodyTop },
            bodyRadius,
          ),
          ShapeGeometry.ellipsePath(x + w / 2, y + headRadius, headRadius, headRadius),
        );
      }
      case "Cylinder":
        return ShapeGeometry.#cylinder(box);
      case "Pipe":
        return ShapeGeometry.#pipe(box);
      case "WebBrowser":
      case "Window":
        return this.#window(box);
      case "MobileDevicePortrait":
        return {
          bodies: [ShapeGeometry.rectanglePath(box, 10)],
          details: [
            ShapeGeometry.rectanglePath({ x: x + 8, y: y + 24, width: w - 16, height: h - 48 }, 2),
            ShapeGeometry.#linePath(x + w / 2 - 12, y + 12, x + w / 2 + 12, y + 12),
            ShapeGeometry.ellipsePath(x + w / 2, y + h - 12, 5, 5),
          ],
          marks: [],
        };
      case "MobileDeviceLandscape":
        return {
          bodies: [ShapeGeometry.rectanglePath(box, 10)],
          details: [
            ShapeGeometry.rectanglePath({ x: x + 24, y: y + 8, width: w - 48, height: h - 16 }, 2),
            ShapeGeometry.#linePath(x + 12, y + h / 2 - 12, x + 12, y + h / 2 + 12),
            ShapeGeometry.ellipsePath(x + w - 12, y + h / 2, 5, 5),
          ],
          marks: [],
        };
      case "Hexagon":
        return ShapeGeometry.#bodies(
          ShapeGeometry.#polygonPath([
            [x + w / 4, y],
            [x + (3 * w) / 4, y],
            [x + w, y + h / 2],
            [x + (3 * w) / 4, y + h],
            [x + w / 4, y + h],
            [x, y + h / 2],
          ]),
        );
      case "Folder":
        return ShapeGeometry.#folder(box);
      case "Component":
        return ShapeGeometry.#component(box);
      case "Ellipse":
        return ShapeGeometry.#bodies(ShapeGeometry.ellipsePath(x + w / 2, y + h / 2, w / 2, h / 2));
      case "Circle": {
        const r = Math.min(w, h) / 2;
        return ShapeGeometry.#bodies(ShapeGeometry.ellipsePath(x + w / 2, y + h / 2, r, r));
      }
      case "Diamond":
        return ShapeGeometry.#bodies(
          ShapeGeometry.#polygonPath([
            [x + w / 2, y],
            [x + w, y + h / 2],
            [x + w / 2, y + h],
            [x, y + h / 2],
          ]),
        );
    }
  }

  static #cylinder(box: Box): ShapeParts {
    const { x, y, width: w, height: h } = box;
    const ry = ShapeGeometry.#lidOf(h);
    const rx = w / 2;
    return {
      bodies: [
        `M${ShapeGeometry.#n(x)},${ShapeGeometry.#n(y + ry)}A${ShapeGeometry.#n(rx)},${ShapeGeometry.#n(ry)} 0 0 1 ${ShapeGeometry.#n(x + w)},${ShapeGeometry.#n(y + ry)}` +
          `V${ShapeGeometry.#n(y + h - ry)}A${ShapeGeometry.#n(rx)},${ShapeGeometry.#n(ry)} 0 0 1 ${ShapeGeometry.#n(x)},${ShapeGeometry.#n(y + h - ry)}Z`,
      ],
      details: [
        `M${ShapeGeometry.#n(x)},${ShapeGeometry.#n(y + ry)}A${ShapeGeometry.#n(rx)},${ShapeGeometry.#n(ry)} 0 0 0 ${ShapeGeometry.#n(x + w)},${ShapeGeometry.#n(y + ry)}`,
      ],
      marks: [],
    };
  }

  static #pipe(box: Box): ShapeParts {
    const { x, y, width: w, height: h } = box;
    const rx = ShapeGeometry.#capOf(w);
    const ry = h / 2;
    return {
      bodies: [
        `M${ShapeGeometry.#n(x + rx)},${ShapeGeometry.#n(y)}H${ShapeGeometry.#n(x + w - rx)}A${ShapeGeometry.#n(rx)},${ShapeGeometry.#n(ry)} 0 0 1 ${ShapeGeometry.#n(x + w - rx)},${ShapeGeometry.#n(y + h)}` +
          `H${ShapeGeometry.#n(x + rx)}A${ShapeGeometry.#n(rx)},${ShapeGeometry.#n(ry)} 0 0 1 ${ShapeGeometry.#n(x + rx)},${ShapeGeometry.#n(y)}Z`,
      ],
      details: [
        `M${ShapeGeometry.#n(x + w - rx)},${ShapeGeometry.#n(y)}A${ShapeGeometry.#n(rx)},${ShapeGeometry.#n(ry)} 0 0 0 ${ShapeGeometry.#n(x + w - rx)},${ShapeGeometry.#n(y + h)}`,
      ],
      marks: [],
    };
  }

  #window(box: Box): ShapeParts {
    const { x, y, width: w, height: h } = box;
    const bar = Math.min(BAR, h / 4);
    const dots = [10, 18, 26].map((offset) => ({ cx: x + offset, cy: y + bar / 2, r: 2.5 }));
    const details = [ShapeGeometry.#linePath(x, y + bar, x + w, y + bar)];
    if (this.shape === "WebBrowser" && w > 60) {
      details.push(
        ShapeGeometry.rectanglePath(
          { x: x + 36, y: y + bar / 4, width: w - 44, height: bar / 2 },
          3,
        ),
      );
    }
    return {
      bodies: [ShapeGeometry.rectanglePath(box, 5)],
      details,
      marks: dots,
    };
  }

  static #folder(box: Box): ShapeParts {
    const { x, y, width: w, height: h } = box;
    const tab = h / 8;
    const r = Math.min(5, tab / 2);
    const arc = (toX: number, toY: number) =>
      `A${ShapeGeometry.#n(r)},${ShapeGeometry.#n(r)} 0 0 1 ${ShapeGeometry.#n(toX)},${ShapeGeometry.#n(toY)}`;
    return {
      bodies: [
        `M${ShapeGeometry.#n(x + r)},${ShapeGeometry.#n(y)}H${ShapeGeometry.#n(x + w / 3 - r)}${arc(x + w / 3, y + r)}V${ShapeGeometry.#n(y + tab)}` +
          `H${ShapeGeometry.#n(x + w - r)}${arc(x + w, y + tab + r)}V${ShapeGeometry.#n(y + h - r)}${arc(x + w - r, y + h)}` +
          `H${ShapeGeometry.#n(x + r)}${arc(x, y + h - r)}V${ShapeGeometry.#n(y + r)}${arc(x + r, y)}Z`,
      ],
      details: [],
      marks: [],
    };
  }

  static #component(box: Box): ShapeParts {
    const { x, y, width: w, height: h } = box;
    const offset = w / 12;
    const block = { width: w / 6, height: h / 8 };
    const blockAt = (centreY: number) =>
      ShapeGeometry.rectanglePath(
        { x, y: centreY - block.height / 2, width: block.width, height: block.height },
        2,
      );
    return {
      bodies: [
        ShapeGeometry.rectanglePath({ x: x + offset, y, width: w - offset, height: h }, 4),
        blockAt(y + h / 4),
        blockAt(y + (3 * h) / 4),
      ],
      details: [],
      marks: [],
    };
  }

  static #bodies(...bodies: string[]): ShapeParts {
    return { bodies, details: [], marks: [] };
  }

  /** The drawn silhouette, for docking: every body of the shape in one path. */
  outlinePath(box: Box): string {
    return this.shapeParts(box).bodies.join("");
  }

  /**
   * The area the text stack is centred in (SPEC 6.2), relative to the shape's box. Curved and pointed
   * shapes take the largest rectangle inside the outline, so a full stack never crosses it.
   */
  textAreaOf(width: number, height: number): Box {
    switch (this.shape) {
      case "Box":
      case "RoundedBox":
        return ShapeGeometry.#inset({ width, height }, { left: 16, top: 16 });
      case "Person": {
        const { bodyTop } = ShapeGeometry.#personMetrics(width, height);
        return ShapeGeometry.#inset(
          { width, height },
          { left: 16, top: bodyTop + 12, right: 16, bottom: 12 },
        );
      }
      case "Cylinder":
        return ShapeGeometry.#inset(
          { width, height },
          { left: 16, top: 2 * ShapeGeometry.#lidOf(height), right: 16, bottom: 16 },
        );
      case "Pipe":
        return ShapeGeometry.#inset(
          { width, height },
          { left: 2 * ShapeGeometry.#capOf(width), top: 16 },
        );
      case "WebBrowser":
      case "Window": {
        const bar = Math.min(BAR, height / 4);
        return ShapeGeometry.#inset(
          { width, height },
          { left: 16, top: bar + 8, right: 16, bottom: 16 },
        );
      }
      case "MobileDevicePortrait":
        return ShapeGeometry.#inset({ width, height }, { left: 16, top: 32 });
      case "MobileDeviceLandscape":
        return ShapeGeometry.#inset({ width, height }, { left: 32, top: 16 });
      case "Hexagon":
        return ShapeGeometry.#inset(
          { width, height },
          { left: 0.15 * width + 4, top: 0.2 * height },
        );
      case "Folder":
        return ShapeGeometry.#inset(
          { width, height },
          { left: 16, top: height / 8 + 8, right: 16, bottom: 16 },
        );
      case "Component":
        return ShapeGeometry.#inset(
          { width, height },
          { left: width / 6 + 12, top: 16, right: 16, bottom: 16 },
        );
      case "Ellipse":
        return ShapeGeometry.#inset(
          { width, height },
          { left: 0.15 * width, top: ((1 - Math.sqrt(0.51)) / 2) * height },
        );
      case "Circle": {
        const side = Math.min(width, height);
        const left = (width - side) / 2 + 0.15 * side;
        const top = (height - side) / 2 + ((1 - Math.sqrt(0.51)) / 2) * side;
        return { x: left, y: top, width: 0.7 * side, height: Math.sqrt(0.51) * side };
      }
      case "Diamond":
        return ShapeGeometry.#inset({ width, height }, { left: width / 4, top: height / 4 });
    }
  }

  /**
   * Inside the outline at the bottom right, or at the bottom centre of a round or pointed shape,
   * where a wider chip (a child count) sits higher, since those outlines narrow toward the bottom.
   */
  badgeSlotOf(width: number, height: number, badgeWidth = BADGE_SIZE): BadgeSlot {
    const halfChip = badgeWidth / 2 + BADGE_CLEARANCE;
    switch (this.shape) {
      case "Person":
        return { align: "right", x: width - 20, bottom: height - 18 };
      case "Cylinder":
        return { align: "right", x: width - 12, bottom: height - 12 };
      case "Pipe":
        return {
          align: "right",
          x: width - 2 * ShapeGeometry.#capOf(width) - 6,
          bottom: height - 8,
        };
      case "MobileDevicePortrait":
        return { align: "right", x: width - 16, bottom: height - 32 };
      case "MobileDeviceLandscape":
        return { align: "right", x: width - 32, bottom: height - 16 };
      case "Hexagon":
        return { align: "right", x: (3 * width) / 4, bottom: height - 8 };
      case "Ellipse":
        return {
          align: "centre",
          x: width / 2,
          bottom: Math.min(
            height - 12,
            height / 2 + ShapeGeometry.#ellipseDepthAt(halfChip, width / 2, height / 2),
          ),
        };
      case "Circle": {
        const radius = Math.min(width, height) / 2;
        return {
          align: "centre",
          x: width / 2,
          bottom:
            height / 2 +
            Math.min(radius - 12, ShapeGeometry.#ellipseDepthAt(halfChip, radius, radius)),
        };
      }
      case "Diamond":
        return {
          align: "centre",
          x: width / 2,
          bottom: height - Math.max(24, (halfChip * height) / width),
        };
      default:
        return { align: "right", x: width - 8, bottom: height - 8 };
    }
  }

  static drawnShape(shape: ShapeName): DrawnShape {
    return shape in SUBSTITUTES
      ? SUBSTITUTES[shape as keyof typeof SUBSTITUTES]
      : (shape as DrawnShape);
  }

  static #n(value: number): string {
    return String(Math.round(value * 100) / 100);
  }

  static rectanglePath({ x, y, width, height }: Box, radius = 0): string {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2));
    if (r === 0)
      return `M${ShapeGeometry.#n(x)},${ShapeGeometry.#n(y)}H${ShapeGeometry.#n(x + width)}V${ShapeGeometry.#n(y + height)}H${ShapeGeometry.#n(x)}Z`;
    const arc = (toX: number, toY: number) =>
      `A${ShapeGeometry.#n(r)},${ShapeGeometry.#n(r)} 0 0 1 ${ShapeGeometry.#n(toX)},${ShapeGeometry.#n(toY)}`;
    return (
      `M${ShapeGeometry.#n(x + r)},${ShapeGeometry.#n(y)}H${ShapeGeometry.#n(x + width - r)}${arc(x + width, y + r)}` +
      `V${ShapeGeometry.#n(y + height - r)}${arc(x + width - r, y + height)}` +
      `H${ShapeGeometry.#n(x + r)}${arc(x, y + height - r)}V${ShapeGeometry.#n(y + r)}${arc(x + r, y)}Z`
    );
  }

  static ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
    const arc = (toX: number) =>
      `A${ShapeGeometry.#n(rx)},${ShapeGeometry.#n(ry)} 0 1 0 ${ShapeGeometry.#n(toX)},${ShapeGeometry.#n(cy)}`;
    return `M${ShapeGeometry.#n(cx - rx)},${ShapeGeometry.#n(cy)}${arc(cx + rx)}${arc(cx - rx)}Z`;
  }

  static #polygonPath(points: readonly (readonly [number, number])[]): string {
    return `${points.map(([x, y], index) => `${index === 0 ? "M" : "L"}${ShapeGeometry.#n(x)},${ShapeGeometry.#n(y)}`).join("")}Z`;
  }

  static #linePath(x1: number, y1: number, x2: number, y2: number): string {
    return `M${ShapeGeometry.#n(x1)},${ShapeGeometry.#n(y1)}L${ShapeGeometry.#n(x2)},${ShapeGeometry.#n(y2)}`;
  }

  /** A person's head and body proportions follow the shorter side, so a resized person stays one. */
  static #personMetrics(width: number, height: number) {
    const side = Math.min(width, height);
    const headRadius = side / 4.5;
    const bodyTop = side / 2.5;
    const bodyRadius = Math.min(35 * (side / 216), (height - bodyTop) / 2, width / 2);
    return { side, headRadius, bodyTop, bodyRadius };
  }

  static #lidOf(height: number): number {
    return Math.min(LID, height / 6);
  }

  static #capOf(width: number): number {
    return Math.min(LID, width / 6);
  }

  /** The box inside `size` with these margins; right and bottom default to left and top. */
  static #inset({ width, height }: Size, { left, top, right = left, bottom = top }: Margins): Box {
    return {
      x: left,
      y: top,
      width: Math.max(0, width - left - right),
      height: Math.max(0, height - top - bottom),
    };
  }

  /** How far below its centre an ellipse is still `halfWidth` wide on either side. */
  static #ellipseDepthAt(halfWidth: number, radiusX: number, radiusY: number): number {
    return halfWidth >= radiusX ? 0 : radiusY * Math.sqrt(1 - (halfWidth / radiusX) ** 2);
  }

  /** A person's two arm lines (Structurizr's), relative to the box; drawn below the text. */
  static personArms(width: number, height: number): { xs: [number, number]; top: number } {
    const { side } = ShapeGeometry.#personMetrics(width, height);
    return { xs: [width / 5, width - width / 5], top: side / 1.5 };
  }
}
