/** The notation in SVG, its colours and shapes from the schema model's notation. */

import BaseRenderer from "diagram-js/lib/draw/BaseRenderer";
import {
  append as svgAppend,
  attr as svgAttr,
  classes as svgClasses,
  create as svgCreate,
} from "tiny-svg";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { ConnectionLike, ElementLike, ShapeLike } from "diagram-js/lib/model/Types";
import {
  FLOW_SPEC,
  INTERACTION_MODE_SPECS,
  TEAM_TYPE_SPECS,
  dashArray,
} from "@miragon/team-topologies-schema-model";
import { MIRAGON } from "../theme/index.js";
import { Colour } from "./colour.js";
import { FONT, STROKE_MUTED, TT_RENDER_PRIORITY } from "./styles.js";
import { HIGH_CONTRAST_UNDERLAY_CLASS, Underlay, UNDERLAY_EXTRA_WIDTH } from "./underlay.js";
import { type LabelLayout, LabelPlacement, LINE_HEIGHT } from "./label-layout.js";
import {
  isTtAnnotation,
  isTtAssociation,
  isTtElement,
  isTtFlow,
  isTtInteraction,
  isTtTeam,
  type TtAnnotation,
  type TtFlow,
  type TtInteraction,
  type TtTeam,
} from "../model/index.js";

type Attrs = Record<string, string | number>;

/** The box a team's outline or an interaction's glyph is drawn into. */
interface GlyphFrame {
  readonly shape: string;
  readonly width: number;
  readonly height: number;
  readonly strokeWidth: number;
}

/** A shape's fill and contour, and whether the contour sits on the high-contrast underlay. */
interface OutlinePaint {
  readonly shape: (attrs: Attrs) => SVGElement;
  readonly area: Attrs;
  readonly contour: Attrs;
  readonly onUnderlay: boolean;
}

export default class TeamTopologiesRenderer extends BaseRenderer {
  static $inject = ["eventBus"];

  constructor(eventBus: EventBus) {
    super(eventBus, TT_RENDER_PRIORITY);
  }

  override canRender(element: ElementLike): boolean {
    return isTtElement(element) || isTtAssociation(element);
  }

  override drawShape(visuals: SVGElement, element: ShapeLike): SVGElement {
    if (isTtTeam(element)) return this.drawTeam(visuals, element);
    if (isTtInteraction(element)) return this.drawInteraction(visuals, element);
    if (isTtFlow(element)) return this.drawFlow(visuals, element);
    if (isTtAnnotation(element)) return this.drawAnnotation(visuals, element);
    const rect = svgAttr(svgCreate("rect"), {
      width: element.width,
      height: element.height,
      fill: MIRAGON.linie,
    });
    svgAppend(visuals, rect);
    return rect;
  }

  override drawConnection(visuals: SVGElement, connection: ConnectionLike): SVGElement {
    const line = svgAttr(svgCreate("path"), {
      d: TeamTopologiesRenderer.waypointsPath(connection.waypoints),
      fill: "none",
      stroke: STROKE_MUTED,
      "stroke-width": 1.5,
      "stroke-dasharray": "4 4",
      "stroke-linecap": "round",
    });
    svgAppend(visuals, line);
    return line;
  }

  override getShapePath(shape: ShapeLike): string {
    const { x, y, width, height } = shape;
    return `M${x},${y}l${width},0l0,${height}l${-width},0z`;
  }

  override getConnectionPath(connection: ConnectionLike): string {
    return TeamTopologiesRenderer.waypointsPath(connection.waypoints);
  }

  // --- teams ---------------------------------------------------------------

  private drawTeam(visuals: SVGElement, team: TtTeam): SVGElement {
    const spec = TEAM_TYPE_SPECS[team.teamType] ?? TEAM_TYPE_SPECS["stream-aligned"];
    const w = Math.max(team.width, 1);
    const h = Math.max(team.height, 1);
    const sw = spec.strokeWidth;
    const dash = dashArray(spec.strokeStyle, sw);
    const outline = this.appendOutline(visuals, {
      shape: (attrs) =>
        this.teamOutline({ shape: spec.shape, width: w, height: h, strokeWidth: sw }, attrs),
      area: { fill: team.fill ?? spec.fill },
      contour: {
        stroke: team.stroke ?? spec.stroke,
        "stroke-width": sw,
        ...(dash ? { "stroke-dasharray": dash } : {}),
        "stroke-linejoin": "round",
      },
      onUnderlay: new Underlay(spec.stroke).carriesContour(team.stroke),
    });
    this.appendLabel(visuals, team.ttLabel ?? "", new LabelPlacement(team).layout());
    return outline;
  }

  private teamOutline(frame: GlyphFrame, attrs: Attrs): SVGElement {
    const { shape: kind, width: w, height: h, strokeWidth: sw } = frame;
    const i = sw / 2;
    const iw = w - sw;
    const ih = h - sw;
    if (kind === "octagon") {
      const c = Math.min(iw, ih) * 0.29;
      return svgAttr(svgCreate("polygon"), {
        points: TeamTopologiesRenderer.octagon(i, iw, ih, c),
        ...attrs,
      });
    }
    const rx = kind === "rect" ? 4 : Math.min(20, ih / 2, iw / 2);
    return svgAttr(svgCreate("rect"), { x: i, y: i, width: iw, height: ih, rx, ry: rx, ...attrs });
  }

  // --- interactions --------------------------------------------------------

  private drawInteraction(visuals: SVGElement, el: TtInteraction): SVGElement {
    const spec = INTERACTION_MODE_SPECS[el.mode] ?? INTERACTION_MODE_SPECS.collaboration;
    const w = Math.max(el.width, 1);
    const h = Math.max(el.height, 1);
    const sw = 2;
    const paint = Colour.interactionPaint(el);
    const glyph = this.appendOutline(visuals, {
      shape: (attrs) =>
        TeamTopologiesRenderer.interactionGlyph(
          { shape: spec.shape, width: w, height: h, strokeWidth: sw },
          attrs,
        ),
      area: {
        fill: paint.fill,
        ...(paint.fillOpacity < 1 ? { "fill-opacity": paint.fillOpacity } : {}),
      },
      contour: {
        stroke: el.stroke ?? spec.stroke,
        "stroke-width": sw,
        "stroke-dasharray": dashArray(spec.strokeStyle, sw) || "6 4",
        "stroke-linejoin": "round",
      },
      onUnderlay: new Underlay(spec.stroke).carriesContour(el.stroke),
    });
    this.appendLabel(visuals, el.ttLabel ?? "", new LabelPlacement(el).layout());
    return glyph;
  }

  /**
   * One element, or on the high-contrast underlay two: the fill carries the underlay as its stroke
   * and stays first, which diagram-js's markers tint.
   */
  private appendOutline(
    visuals: SVGElement,
    { shape, area, contour, onUnderlay }: OutlinePaint,
  ): SVGElement {
    if (!onUnderlay) {
      const outline = shape({ ...area, ...contour });
      svgAppend(visuals, outline);
      return outline;
    }
    const underlay = shape({
      ...area,
      ...contour,
      stroke: "none",
      "stroke-width": Number(contour["stroke-width"]) + UNDERLAY_EXTRA_WIDTH,
    });
    svgClasses(underlay).add(HIGH_CONTRAST_UNDERLAY_CLASS);
    svgAppend(visuals, underlay);
    svgAppend(visuals, shape({ fill: "none", ...contour }));
    return underlay;
  }

  // --- flow of change ------------------------------------------------------

  private drawFlow(visuals: SVGElement, el: TtFlow): SVGElement {
    const w = Math.max(el.width, 1);
    const h = Math.max(el.height, 1);
    const sw = FLOW_SPEC.strokeWidth;
    const i = sw / 2;
    const head = LabelPlacement.flowHeadWidth(w, h);
    const shaft = h * 0.5;
    const top = (h - shaft) / 2;
    const bot = top + shaft;
    const pts = [
      [i, top],
      [w - head, top],
      [w - head, i],
      [w - i, h / 2],
      [w - head, h - i],
      [w - head, bot],
      [i, bot],
    ]
      .map((p) => p.join(","))
      .join(" ");
    const arrow = svgAttr(svgCreate("polygon"), {
      points: pts,
      fill: "none",
      stroke: FLOW_SPEC.stroke,
      "stroke-width": sw,
      "stroke-dasharray": dashArray(FLOW_SPEC.strokeStyle, sw) || "6 4",
      "stroke-linejoin": "round",
    });
    svgAppend(visuals, arrow);
    this.appendLabel(visuals, el.ttLabel ?? "", new LabelPlacement(el).layout());
    return arrow;
  }

  // --- annotations ---------------------------------------------------------

  private drawAnnotation(visuals: SVGElement, el: TtAnnotation): SVGElement {
    const w = Math.max(el.width, 1);
    const h = Math.max(el.height, 1);
    const sw = 1.5;
    const i = sw / 2;
    const arm = Math.min(14, w / 2);
    const bracket = svgAttr(svgCreate("path"), {
      d: `M${arm},${i} L${i},${i} L${i},${h - i} L${arm},${h - i}`,
      fill: "none",
      stroke: STROKE_MUTED,
      "stroke-width": sw,
      "stroke-linejoin": "round",
    });
    svgAppend(visuals, bracket);
    this.appendLabel(visuals, el.ttLabel ?? "", new LabelPlacement(el).layout());
    return bracket;
  }

  // --- shared label rendering (wrapped, no halo) ---------------------------

  private appendLabel(visuals: SVGElement, text: string, layout: LabelLayout): void {
    const { box, fontSize } = layout;
    const lines = LabelPlacement.lines(text, layout);
    const lineHeight = fontSize * LINE_HEIGHT;
    const centred = layout.align === "center";
    const x = centred ? box.x + box.width / 2 : box.x;
    const startY = centred
      ? box.y + box.height / 2 - ((lines.length - 1) * lineHeight) / 2
      : box.y + lineHeight / 2;
    lines.forEach((ln, idx) => {
      if (!ln) return;
      const t = svgAttr(svgCreate("text"), {
        x,
        y: startY + idx * lineHeight,
        "font-family": FONT.family,
        "font-size": fontSize,
        fill: layout.fill,
        "text-anchor": centred ? "middle" : "start",
        "dominant-baseline": "central",
        "font-weight": layout.fontWeight,
        ...(layout.letterSpacingEm ? { "letter-spacing": `${layout.letterSpacingEm}em` } : {}),
      });
      t.textContent = ln;
      svgAppend(visuals, t);
    });
  }

  private static interactionGlyph(frame: GlyphFrame, attrs: Attrs): SVGElement {
    const { shape, width: w, height: h, strokeWidth: sw } = frame;
    const i = sw / 2;
    if (shape === "circle") {
      return svgAttr(svgCreate("ellipse"), {
        cx: w / 2,
        cy: h / 2,
        rx: (w - sw) / 2,
        ry: (h - sw) / 2,
        ...attrs,
      });
    }
    if (shape === "triangle") {
      // Point up — the tip indicates the direction the service is provided.
      const pts = `${w / 2},${i} ${w - i},${h - i} ${i},${h - i}`;
      return svgAttr(svgCreate("polygon"), { points: pts, ...attrs });
    }
    const skew = Math.min(w * 0.26, h * 0.85);
    const pts = `${i + skew},${i} ${w - i},${i} ${w - i - skew},${h - i} ${i},${h - i}`;
    return svgAttr(svgCreate("polygon"), { points: pts, ...attrs });
  }

  private static octagon(i: number, w: number, h: number, c: number): string {
    return [
      [i + c, i],
      [i + w - c, i],
      [i + w, i + c],
      [i + w, i + h - c],
      [i + w - c, i + h],
      [i + c, i + h],
      [i, i + h - c],
      [i, i + c],
    ]
      .map((p) => p.join(","))
      .join(" ");
  }

  private static waypointsPath(waypoints: ReadonlyArray<{ x: number; y: number }>): string {
    return waypoints.map((point, idx) => `${idx === 0 ? "M" : "L"}${point.x},${point.y}`).join(" ");
  }
}
