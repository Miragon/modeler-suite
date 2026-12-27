import type { Box, LineStyle, Point } from "@miragon/c4-schema-model";
import type { SceneBoundary, SceneElement, SceneRelationship } from "../model/index.js";
import { TextLayout } from "./elementTextLayout.js";
import { BADGE_FONT } from "./typography.js";
import type { TextBands } from "./textTypes.js";
import { DRILL_CLASS, DrillBadgeLayout } from "./drillBadge.js";
import { LinePath } from "./lines.js";
import { LUCIDE_STROKE_WIDTH, ZOOM_IN_NODES } from "./lucide.js";
import { ShapeGeometry } from "./shapes.js";
import { Paints, type FillRole, type Paint, type StrokeRole } from "./styles.js";
import { Svg } from "./svg.js";

/** Draws a scene's items into one parent: a shape's or a connection's visuals. */
export class ItemDrawing {
  readonly #visuals: SVGElement;

  constructor(visuals: SVGElement) {
    this.#visuals = visuals;
  }

  /** Style widths are 1..4 modeler units (SPEC 6.4); a hand-built or foreign style stays inside. */
  static #clampWidth(width: number): number {
    return Number.isFinite(width) ? Math.min(4, Math.max(1, width)) : 2;
  }

  static #bandClass(band: string): string {
    return `c4-band c4-band-${band}`;
  }

  /**
   * An element in the coordinates of its shape (SPEC 6.2-6.5): the outline inset by half its stroke,
   * so nothing is drawn outside the box, then the details, the text stack and the drill badge.
   * Returns the body.
   */
  element(element: SceneElement): SVGElement {
    const { style } = element;
    const shape = ShapeGeometry.drawnShape(element.shape);
    const { width, height } = element.box;
    const strokeWidth = ItemDrawing.#clampWidth(style.strokeWidth);
    const inset = strokeWidth / 2;
    const parts = new ShapeGeometry(shape).shapeParts({
      x: inset,
      y: inset,
      width: Math.max(0, width - strokeWidth),
      height: Math.max(0, height - strokeWidth),
    });
    const fill = Paints.of(style.fill, "cd-c-fill-plot");
    const stroke = Paints.of(style.stroke, "cd-c-stroke-text");
    // Lines and marks on the fill take the text's colour: on a fill the author set, the outline's
    // colour can sit too close to the fill to read (guide §3.6: lines 3:1 on what they sit on).
    const textColour = TextLayout.selfSetTextColour(style);
    const detail = Paints.of(textColour, "cd-c-stroke-text");
    const dash = LinePath.dashArray(style.border, strokeWidth, "outline");

    new Svg(this.#visuals).append(
      Svg.element("path", {
        class: FEEDBACK_CLASS,
        d: new ShapeGeometry(shape).outlinePath({
          x: -FEEDBACK_GAP,
          y: -FEEDBACK_GAP,
          width: width + 2 * FEEDBACK_GAP,
          height: height + 2 * FEEDBACK_GAP,
        }),
        fill: "none",
        stroke: "none",
        "stroke-width": FEEDBACK_WIDTH,
        display: "none",
      }),
    );
    const bodies = parts.bodies.map((d) => {
      const path = Svg.element("path", {
        class: "c4-body",
        d,
        "stroke-width": strokeWidth,
        "stroke-dasharray": dash,
        "stroke-linejoin": "round",
      });
      new Paints(path).apply("fill", fill);
      new Paints(path).apply("stroke", stroke);
      return new Svg(this.#visuals).append(path);
    });
    for (const d of parts.details) {
      const path = Svg.element("path", {
        class: "c4-detail",
        d,
        fill: "none",
        "stroke-width": Math.min(strokeWidth, DETAIL_WIDTH),
        "stroke-linecap": "round",
      });
      new Paints(path).apply("stroke", detail);
      new Svg(this.#visuals).append(path);
    }
    for (const mark of parts.marks) {
      const circle = Svg.element("circle", {
        class: "c4-detail",
        cx: mark.cx,
        cy: mark.cy,
        r: mark.r,
      });
      new Paints(circle).apply("fill", Paints.of(textColour, "cd-c-fill-text"));
      new Svg(this.#visuals).append(circle);
    }

    const layout = TextLayout.ofElement(element);
    if (shape === "Person") this.#drawArms(element, layout.bands, { inset, paint: detail });
    for (const band of layout.bands) {
      new Svg(this.#visuals).appendBand(band, element.box, ItemDrawing.#bandClass(band.band));
    }
    this.#drawDrillBadge(element);
    const [body] = bodies;
    if (!body) throw new Error(`The shape ${shape} has no body.`);
    return body;
  }

  /** Structurizr's arm lines, started below the text so they never run through a line of it. */
  #drawArms(
    element: SceneElement,
    bands: TextBands["bands"],
    { inset, paint }: { readonly inset: number; readonly paint: Paint<StrokeRole> },
  ): void {
    const { width, height } = element.box;
    const arms = ShapeGeometry.personArms(width, height);
    const textBottom = Math.max(
      0,
      ...bands
        .filter((band) => band.lines.length > 0)
        .map((band) => band.box.y + band.box.height - element.box.y),
    );
    const top = Math.max(arms.top, textBottom + ARM_GAP);
    const bottom = height - inset;
    if (bottom - top < 8) return;
    for (const x of arms.xs) {
      const path = Svg.element("path", {
        class: "c4-detail",
        d: new LinePath([
          { x, y: top },
          { x, y: bottom },
        ]).polyline(),
        fill: "none",
        "stroke-width": 1,
      });
      new Paints(path).apply("stroke", paint);
      new Svg(this.#visuals).append(path);
    }
  }

  /** The drill badge (SPEC 6.5): part of the shape's graphics, stripped from every export. */
  #drawDrillBadge(element: SceneElement): void {
    const badge = DrillBadgeLayout.of(element);
    if (!badge) return;
    const origin = element.box;
    const group = new Svg(this.#visuals).append(Svg.element("g", { class: DRILL_CLASS }));
    const chip = Svg.element("rect", {
      x: badge.box.x - origin.x,
      y: badge.box.y - origin.y,
      width: badge.box.width,
      height: badge.box.height,
      rx: 4,
      "stroke-width": 1,
    });
    new Paints(chip).applyRole("cd-c-fill-flaeche-hoch");
    new Paints(chip).applyRole("cd-c-stroke-linie");
    new Svg(group).append(chip);
    const scale = badge.icon.width / 24;
    const icon = new Svg(group).append(
      Svg.element("g", {
        transform: `translate(${badge.icon.x - origin.x} ${badge.icon.y - origin.y}) scale(${scale})`,
      }),
    );
    for (const [tag, attributes] of ZOOM_IN_NODES) {
      const node = Svg.element(tag as "circle" | "line", {
        ...attributes,
        fill: "none",
        "stroke-width": LUCIDE_STROKE_WIDTH,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
      new Paints(node).applyRole("cd-c-stroke-text");
      new Svg(icon).append(node);
    }
    if (badge.count) {
      const count = Svg.element("text", {
        x: badge.count.x - origin.x,
        y: badge.count.y - origin.y,
        "font-family": BADGE_FONT.family,
        "font-size": BADGE_FONT.size,
        "font-weight": BADGE_FONT.weight,
        "text-anchor": "start",
        "dominant-baseline": "central",
        "text-rendering": "geometricPrecision",
      });
      new Paints(count).applyRole("cd-c-fill-text");
      count.textContent = badge.count.text;
      new Svg(group).append(count);
    }
  }

  /**
   * A boundary (SPEC 6.5): no fill unless a style sets one, a dashed outline in the contour role,
   * the caption at the bottom left.
   */
  boundary(boundary: SceneBoundary): SVGElement {
    const { style } = boundary;
    const { width, height } = boundary.box;
    const strokeWidth = ItemDrawing.#clampWidth(style.strokeWidth);
    const inset = strokeWidth / 2;
    const frame = Svg.element("path", {
      class: "c4-frame",
      d: ShapeGeometry.rectanglePath(
        { x: inset, y: inset, width: width - strokeWidth, height: height - strokeWidth },
        6,
      ),
      "stroke-width": strokeWidth,
      "stroke-dasharray": LinePath.dashArray(style.border, strokeWidth, "outline"),
    });
    if (style.fill === undefined) frame.setAttribute("fill", "none");
    else new Paints(frame).apply("fill", { colour: style.fill });
    new Paints(frame).apply("stroke", Paints.of(style.stroke, "cd-c-stroke-kontur"));
    new Svg(this.#visuals).append(frame);
    for (const band of TextLayout.ofBoundary(boundary).bands) {
      new Svg(this.#visuals).appendBand(band, boundary.box, ItemDrawing.#bandClass(band.band));
    }
    return frame;
  }

  /** The line and the open chevron at its destination. */
  #drawLine(waypoints: readonly Point[], { thickness, lineStyle, stroke }: LineLook): SVGElement {
    const line = Svg.element("path", {
      class: "c4-line",
      d: new LinePath(waypoints).polyline(),
      fill: "none",
      "stroke-width": thickness,
      "stroke-dasharray": LinePath.dashArray(lineStyle, thickness, "relationship"),
      "stroke-linejoin": "round",
    });
    new Paints(line).apply("stroke", stroke);
    new Svg(this.#visuals).append(line);
    const chevron = new LinePath(waypoints).chevron();
    if (chevron) {
      const arrow = Svg.element("path", {
        class: "c4-arrow",
        d: chevron,
        fill: "none",
        "stroke-width": thickness,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
      new Paints(arrow).apply("stroke", stroke);
      new Svg(this.#visuals).append(arrow);
    }
    return line;
  }

  /**
   * A relationship (SPEC 6.5) through the connection's docked waypoints: the line, the open
   * chevron at the destination, and the label in the label box on a ground of what lies behind it
   * (guide §10.1, Label-Halo), the canvas's ground unless the renderer names another. The label goes
   * into `labelTarget.visuals`, the labels layer's group of the relationship (`RelationshipLabels`).
   */
  relationship(
    relationship: SceneRelationship | undefined,
    waypoints: readonly Point[],
    labelTarget: {
      readonly ground?: Paint<FillRole> | undefined;
      readonly visuals?: SVGElement;
    } = {},
  ): SVGElement {
    const labelGround = labelTarget.ground ?? { role: "cd-c-fill-grund" };
    const labelVisuals = labelTarget.visuals ?? this.#visuals;
    const style = relationship?.style;
    const thickness = ItemDrawing.#clampWidth(style?.thickness ?? 1.5);
    const line = this.#drawLine(waypoints, {
      thickness,
      lineStyle: style?.line ?? "dashed",
      stroke: Paints.of(style?.stroke, "cd-c-stroke-kontur"),
    });
    if (relationship) {
      const label = TextLayout.ofRelationshipLabel(relationship);
      if (label.backing) {
        const ground = Svg.element("rect", {
          class: "c4-label-ground",
          x: label.backing.x,
          y: label.backing.y,
          width: label.backing.width,
          height: label.backing.height,
          rx: 2,
        });
        new Paints(ground).apply("fill", labelGround);
        new Svg(labelVisuals).append(ground);
      }
      for (const band of label.bands) {
        new Svg(labelVisuals).appendBand(band, { x: 0, y: 0 }, ItemDrawing.#bandClass(band.band));
      }
    }
    return line;
  }

  /**
   * What a connect and a bendpoint drag draw while they run: a relationship's dashed line and
   * chevron in the interaction blue (guide §10.1), without a label, since the edit writes none.
   */
  relationshipPreview(waypoints: readonly Point[]): SVGElement {
    return this.#drawLine(waypoints, {
      thickness: 1.5,
      lineStyle: "dashed",
      stroke: { role: "cd-c-stroke-interaktion" },
    });
  }

  /** A shape the scene does not know (yet): its box in the default look. */
  placeholder(box: Box): SVGElement {
    const rect = Svg.element("path", {
      class: "c4-body",
      d: ShapeGeometry.rectanglePath(
        { x: 1, y: 1, width: Math.max(0, box.width - 2), height: Math.max(0, box.height - 2) },
        2,
      ),
      "stroke-width": 2,
    });
    new Paints(rect).applyRole("cd-c-fill-plot");
    new Paints(rect).applyRole("cd-c-stroke-text");
    return new Svg(this.#visuals).append(rect);
  }
}

/** How a relationship's line is drawn. */
interface LineLook {
  readonly thickness: number;
  readonly lineStyle: LineStyle;
  readonly stroke: Paint<StrokeRole>;
}

/** Inner lines (a lid, a title bar) are thinner than the outline, never thicker. */
const DETAIL_WIDTH = 1.5;
const ARM_GAP = 6;

/**
 * diagram-js paints its connect and drop markers on a shape's first visual child. That child is
 * this ring around the outline, not the body, so a marker never repaints the element's fill and
 * its text keeps its contrast (guide §10.4, §10.6). Hidden until a marker shows it, so it counts
 * in no bounding box.
 */
export const FEEDBACK_CLASS = "c4-feedback";
const FEEDBACK_GAP = 4;
const FEEDBACK_WIDTH = 2;
