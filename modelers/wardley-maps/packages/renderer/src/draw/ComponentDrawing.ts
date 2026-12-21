import { append as svgAppend, attr as svgAttr, create as svgCreate } from "tiny-svg";
import type { Point } from "diagram-js/lib/util/Types";
import { COLORS, COMPONENT_RADIUS, COMPONENT_INNER_RADIUS } from "./styles.js";
import {
  ShapeLabels,
  LABEL_METHOD_LINE_SHIFT,
  type LabelPlacement,
  type LineGrowth,
} from "./label-layout.js";
import { SvgMarks } from "./SvgMarks.js";
import type { WardleyShape } from "../model/index.js";

/** Primary name text of a node (contract shared with other modules and consumers' CSS). */
export const NAME_LABEL_CLASS = "wardley-name-label";
/** Groups every evolve visual so tools (e.g. the context pad) can tell the node from its movement. */
export const MOVEMENT_CLASS = "wardley-movement";
/** Labels the user may drag to set an OWM `label [dx, dy]` offset (see the label-drag module). */
export const LABEL_HANDLE_CLASS = "wardley-label-handle";
/** Which offset a dragged label writes: the node's own `labelOffset` or its evolve's. */
export const LABEL_ROLE_ATTRIBUTE = "data-label-role";

/** The marks of a component: its rings and symbols, its planned evolution and its name. */
export class ComponentDrawing {
  readonly #visuals: SVGElement;
  readonly #marks: SvgMarks;
  readonly #shape: WardleyShape;
  readonly #center: Point;

  constructor(visuals: SVGElement, shape: WardleyShape) {
    this.#visuals = visuals;
    this.#marks = new SvgMarks(visuals);
    this.#shape = shape;
    this.#center = { x: shape.width / 2, y: shape.height / 2 };
  }

  /** Planned evolution (canon: DASHED red line with arrow, target label in red). */
  movement(movementDeltaX: number): void {
    const mv = this.#shape.movement;
    if (!mv) return;
    const { x: cx, y: cy } = this.#center;
    const group = svgAttr(svgCreate("g"), { class: MOVEMENT_CLASS });
    svgAppend(this.#visuals, group);
    const marks = new SvgMarks(group);
    const tx = cx + movementDeltaX;
    // End the arrowhead BEFORE the target circle's edge — otherwise the circle hides it entirely.
    const dir = Math.sign(movementDeltaX) || 1;
    const tipX = tx - dir * (COMPONENT_RADIUS + 2);
    // Paper-coloured knock-out: a pipeline's dashed top edge runs through its anchor component's
    // centre line, and two interleaved dash patterns read as one broken line.
    marks.line(
      { x1: cx, y1: cy, x2: tipX, y2: cy },
      {
        stroke: COLORS.plotBackground,
        "stroke-width": 4,
        "stroke-linecap": "butt",
        class: "wardley-movement-underlay",
      },
    );
    marks.line(
      { x1: cx, y1: cy, x2: tipX, y2: cy },
      { stroke: COLORS.movement, "stroke-width": 1.5, "stroke-dasharray": "6 4" },
    );
    marks.arrow({ x: cx, y: cy }, { x: tipX, y: cy }, COLORS.movement);
    // Target circle = direct drag handle: marked by class so the evolve module can intercept a
    // mousedown on it and let the target be moved by dragging (see WardleyEvolveDragging).
    marks.circle({ x: tx, y: cy }, COMPONENT_RADIUS, {
      fill: COLORS.paper,
      stroke: COLORS.movement,
      "stroke-width": 2,
      class: "wardley-evolve-handle",
    });
    // Target label (evolve Old->New) or the component's name — canonically red at the target circle.
    const placement = ShapeLabels.movementLabelPlacement(mv.labelOffset, movementDeltaX);
    const targetName = mv.newLabel ?? this.#shape.wardleyLabel;
    marks.label(
      targetName,
      { x: cx + placement.x, y: cy + placement.y },
      {
        attrs: {
          "font-weight": "500",
          fill: COLORS.movement,
          "text-anchor": placement.anchor,
          class: `wardley-movement-label ${LABEL_HANDLE_CLASS}`,
          [LABEL_ROLE_ATTRIBUTE]: "movement",
        },
        growth: "centered",
      },
    );
    if (mv.method) {
      const lastLineY = ShapeLabels.lastLineBaseline(
        cy + placement.y,
        ShapeLabels.nameLines(targetName).length,
        "centered",
      );
      marks.label(
        mv.method,
        { x: cx + placement.x, y: lastLineY + LABEL_METHOD_LINE_SHIFT },
        { attrs: { "font-size": 10.5, fill: COLORS.movement, "text-anchor": placement.anchor } },
      );
    }
  }

  inertiaMarker(): void {
    const { x: cx, y: cy } = this.#center;
    const bx = cx + COMPONENT_RADIUS + 3;
    this.#marks.line(
      { x1: bx, y1: cy - 13, x2: bx, y2: cy + 13 },
      { stroke: COLORS.inertia, "stroke-width": 3, "stroke-linecap": "round" },
    );
  }

  /** The ring, a second one while it evolves (echoing the BPMN intermediate event), its symbols. */
  rings(): SVGElement {
    const shape = this.#shape;
    // User-picked element color tints stroke and label (default: ink-on-paper look).
    const tint = shape.color ?? COLORS.stroke;
    const ring = this.#marks.circle(this.#center, COMPONENT_RADIUS, {
      fill: COLORS.componentFill,
      stroke: tint,
      "stroke-width": 2,
    });
    if (shape.movement) {
      this.#marks.circle(this.#center, COMPONENT_INNER_RADIUS, {
        fill: "none",
        stroke: tint,
        "stroke-width": 1.5,
      });
    }
    this.#symbols(tint);
    return ring;
  }

  /**
   * Name label (honoring the OWM `label [dx, dy]` offset) plus the optional sourcing method below it.
   * Sourcing stays a subtle text label — deliberately no marker box (product decision: calm canvas).
   */
  label(placement: LabelPlacement, growth: LineGrowth): void {
    const shape = this.#shape;
    const lx = this.#center.x + placement.x;
    const ly = this.#center.y + placement.y;
    this.#marks.label(
      shape.wardleyLabel,
      { x: lx, y: ly },
      {
        attrs: {
          "font-weight": "500",
          "text-anchor": placement.anchor,
          class: `${NAME_LABEL_CLASS} ${LABEL_HANDLE_CLASS}`,
          [LABEL_ROLE_ATTRIBUTE]: "name",
          ...(shape.color ? { fill: shape.color } : {}),
        },
        growth,
      },
    );
    const method = shape.decorators?.method;
    if (method) {
      const lastLineY = ShapeLabels.lastLineBaseline(
        ly,
        ShapeLabels.nameLines(shape.wardleyLabel).length,
        growth,
      );
      this.#marks.label(
        method,
        { x: lx, y: lastLineY + LABEL_METHOD_LINE_SHIFT },
        { attrs: { "font-size": 10.5, "text-anchor": placement.anchor, fill: COLORS.axisText } },
      );
    }
  }

  /** Canon symbols: market = three dots in a triangle, ecosystem = dotted outer ring. */
  #symbols(tint: string): void {
    const dec = this.#shape.decorators;
    const { x: cx, y: cy } = this.#center;
    if (dec?.ecosystem) {
      this.#marks.circle(this.#center, COMPONENT_RADIUS + 3.5, {
        fill: "none",
        stroke: tint,
        "stroke-width": 1.25,
        "stroke-dasharray": "1.5 3",
        "stroke-linecap": "round",
      });
    }
    if (dec?.market) {
      for (const [mx, my] of [
        [0, -3.8],
        [-3.4, 2.4],
        [3.4, 2.4],
      ] as const) {
        this.#marks.circle({ x: cx + mx, y: cy + my }, 1.7, { fill: tint });
      }
    }
  }
}
