import BaseRenderer from "diagram-js/lib/draw/BaseRenderer";
import { append as svgAppend, create as svgCreate, attr as svgAttr } from "tiny-svg";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { ElementLike, ShapeLike, ConnectionLike } from "diagram-js/lib/model/Types";
import type { Point } from "diagram-js/lib/util/Types";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import {
  COLORS,
  FONT,
  COMPONENT_RADIUS,
  ANCHOR_ICON_SIZE,
  ATTITUDE_COLORS,
  ATTITUDE_TITLES,
  LINK_BADGE_CLASS,
  LINK_BADGE_ICON_SIZE,
  LINK_BADGE_RADIUS,
  NOTE_LINE_HEIGHT,
  PIPELINE_ANCHOR_SIZE,
} from "./styles.js";
import { LUCIDE } from "./lucide.js";
import { MaterialIcon, ICON_FAST_FORWARD, ICON_FAST_REWIND, ICON_PERSON } from "./icons.js";
import { ShapeLabels } from "./label-layout.js";
import { SvgMarks } from "./SvgMarks.js";
import {
  ComponentDrawing,
  LABEL_HANDLE_CLASS,
  LABEL_ROLE_ATTRIBUTE,
  NAME_LABEL_CLASS,
} from "./ComponentDrawing.js";
import { ConnectionDrawing } from "./ConnectionDrawing.js";
import {
  isWardleyConnection,
  isWardleyShape,
  type WardleyConnection,
  type WardleyShape,
} from "../model/index.js";
import type EvolutionGrid from "./EvolutionGrid.js";
import type { Injector } from "didi";

/** BaseRenderer default is 1000; 1500 wins the render.shape/render.connection event. */
const WARDLEY_RENDER_PRIORITY = 1500;

const ATTITUDE_TITLE_CLEARANCE = 6;

/**
 * The part of `wardleyLinkOpener` the link mark asks, named here so drawing depends on no editing
 * module.
 */
interface LinkOpenerLike {
  openableLink(shape: WardleyShape): string | undefined;
}

export default class WardleyRenderer extends BaseRenderer {
  static $inject = ["eventBus", "evolutionGrid", "elementRegistry", "injector"];

  constructor(
    eventBus: EventBus,
    private readonly grid: EvolutionGrid,
    private readonly elementRegistry: ElementRegistry,
    private readonly injector: Injector,
  ) {
    super(eventBus, WARDLEY_RENDER_PRIORITY);
  }

  override canRender(element: ElementLike): boolean {
    return isWardleyShape(element) || isWardleyConnection(element);
  }

  override drawShape(visuals: SVGElement, element: ShapeLike): SVGElement {
    const shape = element as unknown as WardleyShape;
    switch (shape.wardleyType) {
      case "pipeline":
        return this.drawPipeline(visuals, shape);
      case "anchor":
        return this.drawAnchor(visuals, shape);
      case "note":
        return this.drawNote(visuals, shape);
      case "attitude":
        return this.drawAttitude(visuals, shape);
      case "annotation":
        return this.drawAnnotation(visuals, shape);
      case "accelerator":
        return this.drawAccelerator(visuals, shape);
      case "submap":
        return this.drawSubmap(visuals, shape);
      case "drawing":
        return this.drawDrawing(visuals, shape);
      case "component":
      default:
        return this.drawComponent(visuals, shape);
    }
  }

  /** Freeform drawing: polyline/polygon from relative points (see WardleyDrawTool). */
  private drawDrawing(visuals: SVGElement, shape: WardleyShape): SVGElement {
    const pts = shape.drawingPoints ?? [];
    const dash =
      shape.strokeStyle === "dashed" ? "8 5" : shape.strokeStyle === "dotted" ? "2 4" : undefined;
    const path = svgAttr(svgCreate(shape.closed ? "polygon" : "polyline"), {
      points: pts.map((p) => `${p.x},${p.y}`).join(" "),
      fill: "none",
      stroke: shape.color ?? COLORS.ink,
      "stroke-width": 2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      ...(dash ? { "stroke-dasharray": dash } : {}),
    });
    svgAppend(visuals, path);
    return path;
  }

  override drawConnection(visuals: SVGElement, element: ConnectionLike): SVGElement {
    return new ConnectionDrawing(element as unknown as WardleyConnection).draw(visuals);
  }

  override getShapePath(shape: ShapeLike): string {
    const { x, y, width, height } = shape;
    return `M${x},${y}l${width},0l0,${height}l${-width},0z`;
  }

  override getConnectionPath(connection: ConnectionLike): string {
    const [first, ...rest] = connection.waypoints;
    if (!first) return "";
    return `M${first.x},${first.y}` + rest.map((p: Point) => `L${p.x},${p.y}`).join("");
  }

  private drawComponent(visuals: SVGElement, shape: WardleyShape): SVGElement {
    const drawing = new ComponentDrawing(visuals, shape);
    const labels = new ShapeLabels(shape);
    const movementDeltaX = labels.movementDeltaX(this.grid);
    if (movementDeltaX !== undefined) drawing.movement(movementDeltaX);
    if (shape.decorators?.inertia) drawing.inertiaMarker();
    const ring = drawing.rings();
    const corner = COMPONENT_RADIUS * Math.SQRT1_2;
    this.drawLinkBadge(visuals, shape, shape.width / 2 - corner, shape.height / 2 + corner);
    drawing.label(
      labels.componentPlacement(movementDeltaX),
      labels.nameLineGrowth(this.elementRegistry),
    );
    return ring;
  }

  private drawAnchor(visuals: SVGElement, shape: WardleyShape): SVGElement {
    const cx = shape.width / 2;
    const cy = shape.height / 2;
    const icon = new MaterialIcon(ICON_PERSON).draw(
      { x: cx, y: cy },
      ANCHOR_ICON_SIZE,
      shape.color ?? COLORS.ink,
    );
    svgAppend(visuals, icon);
    const placement = new ShapeLabels(shape).anchorPlacement();
    new SvgMarks(visuals).label(
      shape.wardleyLabel,
      { x: cx + placement.x, y: cy + placement.y },
      {
        attrs: {
          "text-anchor": placement.anchor,
          "font-weight": "700",
          class: `${NAME_LABEL_CLASS} ${LABEL_HANDLE_CLASS}`,
          [LABEL_ROLE_ATTRIBUTE]: "name",
          ...(shape.color ? { fill: shape.color } : {}),
        },
        growth: new ShapeLabels(shape).nameLineGrowth(this.elementRegistry),
      },
    );
    return icon;
  }

  private drawPipeline(visuals: SVGElement, shape: WardleyShape): SVGElement {
    const width = Math.max(shape.width, 1);
    const tint = shape.color;
    const box = svgAttr(svgCreate("rect"), {
      x: 0,
      y: 0,
      width,
      height: Math.max(shape.height, 1),
      rx: 4,
      // No background fill — the box is a pure outline (the variants stay fully visible).
      fill: "none",
      stroke: tint ?? COLORS.pipeline,
      "stroke-width": 1.25,
      "stroke-dasharray": "6 3",
    });
    svgAppend(visuals, box);
    // OWM anchor convention: if a same-named component exists, THAT component is the anchor —
    // drawing a second ■ (and a duplicate label) on the box would just clutter the line.
    // Only standalone pipelines render their own ■ anchor + name on the top edge.
    const hasNamedComponent = this.elementRegistry
      .filter(
        (el) => isWardleyShape(el) && (el as unknown as WardleyShape).wardleyType === "component",
      )
      .some((c) => (c as unknown as WardleyShape).wardleyLabel === shape.wardleyLabel);
    if (!hasNamedComponent) {
      const half = PIPELINE_ANCHOR_SIZE / 2;
      svgAppend(
        visuals,
        svgAttr(svgCreate("rect"), {
          x: width / 2 - half,
          y: -half,
          width: PIPELINE_ANCHOR_SIZE,
          height: PIPELINE_ANCHOR_SIZE,
          fill: COLORS.componentFill,
          stroke: tint ?? COLORS.stroke,
          "stroke-width": 2,
        }),
      );
      new SvgMarks(visuals).label(
        shape.wardleyLabel,
        { x: width / 2 + half + 6, y: -4 },
        {
          attrs: {
            "font-weight": "500",
            class: NAME_LABEL_CLASS,
            ...(tint ? { fill: tint } : {}),
          },
          growth: new ShapeLabels(shape).nameLineGrowth(this.elementRegistry),
        },
      );
    }
    return box;
  }

  private drawNote(visuals: SVGElement, shape: WardleyShape): SVGElement {
    const color = shape.color;
    const lines = (shape.wardleyLabel ?? "").split("\n");
    const cx = shape.width / 2;
    // Center the block of lines vertically in the box (+4 ~ baseline offset for 13px).
    const y0 = shape.height / 2 - ((lines.length - 1) * NOTE_LINE_HEIGHT) / 2 + 4;
    const attrs = {
      "text-anchor": "middle",
      class: NAME_LABEL_CLASS,
      fill: color ?? COLORS.noteText,
      "font-style": "italic",
      // Colored notes are slightly bolder -> feedback (good/bad) stands out.
      ...(color ? { "font-weight": "600" } : {}),
    };
    const marks = new SvgMarks(visuals);
    let first: SVGElement | undefined;
    lines.forEach((line, i) => {
      const el = marks.label(line, { x: cx, y: y0 + i * NOTE_LINE_HEIGHT }, { attrs });
      if (!first) first = el;
    });
    return first ?? svgCreate("text");
  }

  private drawAttitude(visuals: SVGElement, shape: WardleyShape): SVGElement {
    const kind = shape.attitudeKind ?? "pioneers";
    const c = ATTITUDE_COLORS[kind] ?? ATTITUDE_COLORS["pioneers"]!;
    // A user-picked color overrides the kind palette (stroke + label; the soft fill stays).
    const stroke = shape.color ?? c.stroke;
    const box = svgAttr(svgCreate("rect"), {
      x: 0,
      y: 0,
      width: Math.max(shape.width, 1),
      height: Math.max(shape.height, 1),
      rx: 10,
      fill: c.fill,
      stroke,
      "stroke-width": 1.25,
      "stroke-dasharray": "5 4",
    });
    svgAppend(visuals, box);
    // Regions sit behind every line, so a title inside the box gets struck through by dependencies.
    // Above the top edge it stays clear — unless that would leave the plot (then it stays inside).
    const plotTop = this.grid.toCanvas({ visibility: 1, evolution: 0 }).y;
    const titleAbove = shape.y - ATTITUDE_TITLE_CLEARANCE - FONT.label >= plotTop;
    // Regions are unlabelled as in OWM: the title is always the canonical kind name.
    new SvgMarks(visuals).label(
      ATTITUDE_TITLES[kind] ?? kind,
      { x: titleAbove ? 4 : 10, y: titleAbove ? -ATTITUDE_TITLE_CLEARANCE : 18 },
      {
        attrs: {
          fill: stroke,
          "font-weight": "700",
          "letter-spacing": "0.04em",
          class: "wardley-attitude-title",
        },
      },
    );
    return box;
  }

  private drawAnnotation(visuals: SVGElement, shape: WardleyShape): SVGElement {
    const cx = shape.width / 2;
    const cy = shape.height / 2;
    const marker = new SvgMarks(visuals).circle({ x: cx, y: cy }, 10, {
      fill: COLORS.annotationFill,
      stroke: shape.color ?? COLORS.stroke,
      "stroke-width": 1.25,
    });
    new SvgMarks(visuals).label(
      String(shape.annotationNumber ?? ""),
      { x: cx, y: cy + 4 },
      { attrs: { "text-anchor": "middle", "font-size": 11, "font-weight": "700" }, halo: false },
    );
    if (shape.wardleyLabel) {
      new SvgMarks(visuals).label(
        shape.wardleyLabel,
        { x: cx + 15, y: cy + 4 },
        {
          attrs: { "font-size": 12, fill: COLORS.noteText, class: NAME_LABEL_CLASS },
          growth: new ShapeLabels(shape).nameLineGrowth(this.elementRegistry),
        },
      );
    }
    return marker;
  }

  private drawAccelerator(visuals: SVGElement, shape: WardleyShape): SVGElement {
    const cx = shape.width / 2;
    const cy = shape.height / 2;
    const accelerate = shape.acceleratorDirection !== "deaccelerate";
    // Real arrow symbol (OWM canon: a clearly visible market force, not a text glyph).
    const sym = new MaterialIcon(accelerate ? ICON_FAST_FORWARD : ICON_FAST_REWIND).draw(
      { x: cx, y: cy },
      24,
      shape.color ?? (accelerate ? COLORS.accelerator : COLORS.deaccelerator),
    );
    svgAppend(visuals, sym);
    if (shape.wardleyLabel) {
      new SvgMarks(visuals).label(
        shape.wardleyLabel,
        { x: cx + 15, y: cy + 5 },
        {
          attrs: { "font-size": 12, class: NAME_LABEL_CLASS },
          growth: new ShapeLabels(shape).nameLineGrowth(this.elementRegistry),
        },
      );
    }
    return sym;
  }

  private drawSubmap(visuals: SVGElement, shape: WardleyShape): SVGElement {
    const cx = shape.width / 2;
    const cy = shape.height / 2;
    const r = COMPONENT_RADIUS + 1;
    const tint = shape.color ?? COLORS.stroke;
    const outer = svgAttr(svgCreate("rect"), {
      x: cx - r,
      y: cy - r,
      width: r * 2,
      height: r * 2,
      rx: 3,
      fill: COLORS.componentFill,
      stroke: tint,
      "stroke-width": 2,
    });
    svgAppend(visuals, outer);
    svgAppend(
      visuals,
      svgAttr(svgCreate("rect"), {
        x: cx - r + 3,
        y: cy - r + 3,
        width: r * 2 - 6,
        height: r * 2 - 6,
        rx: 1.5,
        fill: "none",
        stroke: tint,
        "stroke-width": 1,
      }),
    );
    new SvgMarks(visuals).label(
      shape.wardleyLabel,
      { x: cx + r + 6, y: cy - 6 },
      {
        attrs: {
          "font-weight": "500",
          class: NAME_LABEL_CLASS,
          ...(shape.color ? { fill: shape.color } : {}),
        },
        growth: new ShapeLabels(shape).nameLineGrowth(this.elementRegistry),
      },
    );
    this.drawLinkBadge(visuals, shape, cx - r + 1, cy + r - 1);
    return outer;
  }

  /**
   * Marks the element at its lower left, where neither its name, its inertia nor its evolve sits,
   * when the editor can open its link. Only the editing mount has the link opener: the viewer opens
   * no links, so it shows no mark.
   */
  private drawLinkBadge(visuals: SVGElement, shape: WardleyShape, x: number, y: number): void {
    const opener = this.injector.get<LinkOpenerLike | null>("wardleyLinkOpener", false);
    if (!opener?.openableLink(shape)) return;
    const badge = svgAttr(svgCreate("g"), { class: LINK_BADGE_CLASS, "aria-hidden": "true" });
    svgAppend(badge, svgAttr(svgCreate("circle"), { cx: x, cy: y, r: LINK_BADGE_RADIUS }));
    const icon = svgCreate(`<g>${LUCIDE.link}</g>`);
    const iconOffset = LINK_BADGE_ICON_SIZE / 2;
    const iconScale = LINK_BADGE_ICON_SIZE / 24;
    svgAttr(icon, {
      transform: `translate(${x - iconOffset}, ${y - iconOffset}) scale(${iconScale})`,
      fill: "none",
      stroke: "currentColor",
      "stroke-width": 2.5,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
    svgAppend(badge, icon);
    svgAppend(visuals, badge);
  }
}
