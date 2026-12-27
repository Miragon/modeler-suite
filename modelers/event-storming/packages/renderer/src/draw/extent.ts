import type { Point } from "diagram-js/lib/util/Types";
import { FONT, STICKY_CHAR_WIDTH } from "./styles.js";
import type { EventStormingConnection, EventStormingShape } from "../model/index.js";
import { LazyCanvasContext } from "@miragon/modeler-diagram-js";

/** Hotspots stand out with a slight tilt (rotated around the sticky center). */
export const HOTSPOT_ROTATION_DEG = -3;

/** The arrow annotation (`; …`): small italic text centred above the arrow's midpoint. */
export const LINK_LABEL_FONT_SIZE = 11;
const LINK_LABEL_RISE = 5;
/**
 * Chromium on Linux snaps glyph advances to whole pixels at the zoomed size, so the annotation's
 * width would change with the zoom; with geometric precision the canvas measure holds at every
 * zoom.
 */
export const LINK_LABEL_TEXT_RENDERING = "geometricPrecision";
const LINK_LABEL_FONT = `italic ${LINK_LABEL_FONT_SIZE}px ${FONT.family}`;

export interface DrawnBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PositionedShape {
  x: number;
  y: number;
  width: number;
  height: number;
  eventStormingType?: unknown;
}

/** Where a shape stands on the canvas: its centre and the box its drawing covers. */
export class DrawnShape {
  readonly #shape: PositionedShape;

  constructor(shape: PositionedShape) {
    this.#shape = shape;
  }

  center(): Point {
    const shape = this.#shape;
    return { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 };
  }

  /** The box a shape covers on the canvas: a hotspot's tilt reaches past its own box. */
  box(): DrawnBox {
    const shape = this.#shape;
    if (shape.eventStormingType !== "hotspot") {
      return { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
    }
    const angle = Math.abs((HOTSPOT_ROTATION_DEG * Math.PI) / 180);
    const width = shape.width * Math.cos(angle) + shape.height * Math.sin(angle);
    const height = shape.width * Math.sin(angle) + shape.height * Math.cos(angle);
    const center = this.center();
    return { x: center.x - width / 2, y: center.y - height / 2, width, height };
  }
}

/** Horizontal extents from the text's start, where the centred advance begins. */
interface TextMetrics {
  advance: number;
  left: number;
  right: number;
  ascent: number;
  descent: number;
}

const measuringCanvas = new LazyCanvasContext();

/** Where an arrow runs and where its annotation sits, from its stickies as they are now. */
export class ArrowGeometry {
  private constructor(private readonly connection: EventStormingConnection) {}

  static of(connection: EventStormingConnection): ArrowGeometry {
    return new ArrowGeometry(connection);
  }

  /**
   * The ends from the shapes' current centres, cropped at their edges, so the arrowhead shows
   * whatever the z-order.
   */
  endpoints(): [Point, Point] {
    const source = this.connection.source as unknown as EventStormingShape | undefined;
    const target = this.connection.target as unknown as EventStormingShape | undefined;
    const waypoints = this.connection.waypoints;
    if (!source || !target) {
      const first = waypoints[0] ?? { x: 0, y: 0 };
      return [first, waypoints[waypoints.length - 1] ?? first];
    }
    const sourceCenter = new DrawnShape(source).center();
    const targetCenter = new DrawnShape(target).center();
    const start = ArrowGeometry.#rectBoundaryPoint(source, targetCenter);
    const end = ArrowGeometry.#rectBoundaryPoint(target, sourceCenter);
    // Overlapping stickies: fall back to the raw centres instead of crossed-over crop points.
    const along =
      (targetCenter.x - sourceCenter.x) * (end.x - start.x) +
      (targetCenter.y - sourceCenter.y) * (end.y - start.y);
    if (along <= 0) return [sourceCenter, targetCenter];
    return [start, end];
  }

  /** Where the annotation's baseline is centred. */
  labelAnchor(): Point {
    const [start, end] = this.endpoints();
    return { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 - LINK_LABEL_RISE };
  }

  /** The box of the annotation, `undefined` for an arrow without one. */
  labelBox(): DrawnBox | undefined {
    if (!this.connection.linkLabel) return undefined;
    const anchor = this.labelAnchor();
    const { advance, left, right, ascent, descent } = ArrowGeometry.#linkLabelMetrics(
      this.connection.linkLabel,
    );
    const start = anchor.x - advance / 2;
    return { x: start + left, y: anchor.y - ascent, width: right - left, height: ascent + descent };
  }

  /** Point where the ray from the rect center towards `to` exits the (slightly padded) rect. */
  static #rectBoundaryPoint(shape: PositionedShape, to: Point): Point {
    const center = new DrawnShape(shape).center();
    const dx = to.x - center.x;
    const dy = to.y - center.y;
    if (dx === 0 && dy === 0) return center;
    const halfWidth = shape.width / 2 + 2;
    const halfHeight = shape.height / 2 + 2;
    const t = Math.min(
      dx !== 0 ? halfWidth / Math.abs(dx) : Infinity,
      dy !== 0 ? halfHeight / Math.abs(dy) : Infinity,
    );
    return { x: center.x + dx * t, y: center.y + dy * t };
  }

  static #canvasContext(): CanvasRenderingContext2D | null {
    return measuringCanvas.get();
  }

  /**
   * Resolves once the font of the annotations `texts` has loaded or failed; `undefined` when none
   * is pending. A fit before it would frame the fallback's widths.
   */
  static labelFontLoading(texts: readonly string[]): Promise<void> | undefined {
    if (texts.length === 0 || typeof document === "undefined" || !("fonts" in document)) {
      return undefined;
    }
    const sample = texts.join(" ");
    if (document.fonts.check(LINK_LABEL_FONT, sample)) return undefined;
    return document.fonts.load(LINK_LABEL_FONT, sample).then(
      () => undefined,
      () => undefined,
    );
  }

  // Only what SVG collapses: `\s` would also merge a no-break space, which SVG draws.
  static #collapseWhiteSpace(text: string): string {
    return text.replace(/[ \t\n\r]+/g, " ").replace(/^ | $/g, "");
  }

  /**
   * Measured on a 2D canvas, the ink besides the advance: an italic slanted from an upright face
   * leans about 2px past the advance, and the SVG draws that lean.
   */
  static #linkLabelMetrics(text: string): TextMetrics {
    const collapsed = ArrowGeometry.#collapseWhiteSpace(text);
    const context = ArrowGeometry.#canvasContext();
    if (!context) {
      const advance = collapsed.length * LINK_LABEL_FONT_SIZE * (STICKY_CHAR_WIDTH / FONT.label);
      return {
        advance,
        left: 0,
        right: advance,
        ascent: LINK_LABEL_FONT_SIZE,
        descent: LINK_LABEL_FONT_SIZE / 4,
      };
    }
    context.font = LINK_LABEL_FONT;
    context.textRendering = LINK_LABEL_TEXT_RENDERING;
    const metrics = context.measureText(collapsed);
    return {
      advance: metrics.width,
      left: Math.min(0, -metrics.actualBoundingBoxLeft),
      right: Math.max(metrics.width, metrics.actualBoundingBoxRight),
      ascent: metrics.fontBoundingBoxAscent,
      descent: metrics.fontBoundingBoxDescent,
    };
  }
}
