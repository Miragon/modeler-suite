import {
  append as svgAppend,
  attr as svgAttr,
  create as svgCreate,
  remove as svgRemove,
} from "tiny-svg";
import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Element, Shape } from "diagram-js/lib/model/Types";
import { COLORS, DRAWING_INK } from "../draw/index.js";
import type { EventStormingElementFactory } from "../elements/index.js";
import { READ_ONLY_CHANGED_EVENT } from "../read-only/index.js";
import {
  focusCanvasWithoutRing,
  isRendered,
  isUnhandledKey,
  targetsCanvas,
} from "@miragon/modeler-diagram-js";

interface Point {
  x: number;
  y: number;
}

/** Clicking this close (px, canvas coords) to the FIRST/LAST point finishes/closes. */
const CLOSE_RADIUS = 12;

/** The id of the palette entry that starts the tool, which diagram-js writes into `data-action`. */
export const DRAW_TOOL_PALETTE_ENTRY = "draw-tool";

/**
 * The polyline tool, as in Excalidraw: click point by point with a rubber band. A click on the last
 * point, a double-click, Enter, Escape or Space on the tool's entry commits the line, a click on
 * the first closes it; Escape with fewer than two points cancels. The result is one undoable
 * `drawing`. While a line is open, the keys that start a gesture at the pointer do nothing
 * (`holdsLine()`), and an import ends it without a drawing (`endLine()`).
 */
export default class EventStormingDrawTool {
  static $inject = ["canvas", "eventBus", "modeling", "selection", "eventStormingElementFactory"];

  private active = false;
  private points: Point[] = [];
  private cursor: Point | null = null;
  private layer: SVGElement | null = null;

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    private readonly canvas: Canvas,
    private readonly eventBus: EventBus,
    private readonly modeling: Modeling,
    private readonly selection: Selection,
    private readonly factory: EventStormingElementFactory,
  ) {
    eventBus.on("diagram.destroy", () => this.cancel());
    eventBus.on(READ_ONLY_CHANGED_EVENT, (event: { readOnly?: boolean }) => {
      if (event.readOnly) this.cancel();
    });
  }

  isActive(): boolean {
    return this.active;
  }

  /** Whether the tool holds the points of a line in progress, which own the presses on the canvas. */
  holdsLine(): boolean {
    return this.active && this.points.length > 0;
  }

  /** Ends an open line without a drawing, as no change comes from an import (contract L1). */
  endLine(): void {
    if (this.holdsLine()) this.cancel();
  }

  toggle(): void {
    if (this.active) this.cancel();
    else this.activate();
  }

  // The mode class must sit on .event-storming-container, not on getContainer()'s .djs-container.
  private outerContainer(): HTMLElement {
    const container = this.canvas.getContainer();
    return (container.closest(".event-storming-container") as HTMLElement | null) ?? container;
  }

  activate(): void {
    if (this.active) return;
    this.active = true;
    this.points = [];
    this.cursor = null;
    const container = this.canvas.getContainer();
    this.outerContainer().classList.add("event-storming-draw-mode");
    // Capture phase: while drawing, clicks must NOT select/move elements underneath.
    container.addEventListener("mousedown", this.onMouseDown, true);
    container.addEventListener("dblclick", this.onDblClick, true);
    container.addEventListener("mousemove", this.onMouseMove, true);
    document.addEventListener("keydown", this.onKeyDown, true);
    // Light up the palette entry (same channel the tool manager uses).
    this.eventBus.fire("tool-manager.update", { tool: "draw" });
  }

  /** Finishes the current polyline (>= 2 points) and deactivates the tool. */
  finish(): void {
    const pts = [...this.points];
    this.deactivate();
    if (pts.length < 2) return;
    const shape = this.factory.drawingFromCanvasPoints(pts);
    const created = this.modeling.createShape(
      shape as unknown as Shape,
      { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 },
      this.canvas.getRootElement() as Shape,
    );
    this.selection.select(created as unknown as Element);
  }

  /** Closes the shape (polygon) using the collected points. */
  private finishClosed(): void {
    const pts = [...this.points];
    this.deactivate();
    if (pts.length < 3) return;
    const shape = this.factory.drawingFromCanvasPoints(pts, { closed: true });
    const created = this.modeling.createShape(
      shape as unknown as Shape,
      { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 },
      this.canvas.getRootElement() as Shape,
    );
    this.selection.select(created as unknown as Element);
  }

  cancel(): void {
    this.deactivate();
  }

  private deactivate(): void {
    if (!this.active) return;
    this.active = false;
    const container = this.canvas.getContainer();
    this.outerContainer().classList.remove("event-storming-draw-mode");
    container.removeEventListener("mousedown", this.onMouseDown, true);
    container.removeEventListener("dblclick", this.onDblClick, true);
    container.removeEventListener("mousemove", this.onMouseMove, true);
    document.removeEventListener("keydown", this.onKeyDown, true);
    this.points = [];
    this.cursor = null;
    this.clearPreview();
    this.eventBus.fire("tool-manager.update", { tool: null });
  }

  private toCanvasPoint(e: MouseEvent): Point {
    const rect = this.canvas.getContainer().getBoundingClientRect();
    const vb = this.canvas.viewbox();
    const scale = this.canvas.zoom();
    return {
      x: (e.clientX - rect.left) / scale + vb.x,
      y: (e.clientY - rect.top) / scale + vb.y,
    };
  }

  /** Palette/context-pad/menus live INSIDE the container — let their clicks through. */
  private isChromeTarget(e: MouseEvent): boolean {
    const target = e.target as HTMLElement | null;
    return !!target?.closest(".djs-palette, .djs-context-pad, .event-storming-color-picker");
  }

  /**
   * Enter and Escape are the tool's only when aimed at the canvas `<svg>` or the tool's own palette
   * entry, which keeps the focus when Enter starts the tool (guide §5.5). Every other target keeps
   * them, and so does a canvas the host made inert or hid, as in `targetsCanvas`.
   */
  private ownsKey(e: KeyboardEvent): boolean {
    return isUnhandledKey(e) && (targetsCanvas(e, this.canvas) || this.targetsOwnPaletteEntry(e));
  }

  private targetsOwnPaletteEntry(e: KeyboardEvent): boolean {
    const target = e.target;
    if (!(target instanceof Element) || target.closest("[inert]") !== null) return false;
    const entry = target.closest(`.djs-palette [data-action="${DRAW_TOOL_PALETTE_ENTRY}"]`);
    return entry !== null && this.canvas.getContainer().contains(entry) && isRendered(entry);
  }

  /**
   * Space on the tool's entry would toggle the tool off and drop its line, where Enter saves it, so
   * it saves too (guide §5.5). With Alt, Ctrl or Meta it stays the page's.
   */
  private savesWithSpace(e: KeyboardEvent): boolean {
    return (
      e.key === " " &&
      !e.altKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      this.holdsLine() &&
      this.targetsOwnPaletteEntry(e)
    );
  }

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (e.button !== 0 || this.isChromeTarget(e)) return;
    e.preventDefault();
    e.stopPropagation();
    // The prevented default is the browser's focus move: without it Enter and Escape would go to
    // whatever held the focus before.
    focusCanvasWithoutRing(this.canvas);
    // The focus move blurs a host's field or commits an open label, and a host that imports from
    // either has ended the line and the tool with it: the press belongs to no line any more.
    if (!this.active) return;
    const p = this.toCanvasPoint(e);
    const first = this.points[0];
    if (
      first &&
      this.points.length >= 3 &&
      EventStormingDrawTool.distance(p, first) <= CLOSE_RADIUS
    ) {
      this.finishClosed();
      return;
    }
    // Clicking the LAST point again finishes the open line (Excalidraw behavior) — this is
    // the discoverable way out; double-click/Enter/Escape work as well.
    const last = this.points[this.points.length - 1];
    if (last && EventStormingDrawTool.distance(p, last) <= CLOSE_RADIUS) {
      if (this.points.length >= 2) this.finish();
      return;
    }
    this.points.push(p);
    this.renderPreview();
  };

  private readonly onDblClick = (e: MouseEvent): void => {
    if (this.isChromeTarget(e)) return;
    e.preventDefault();
    e.stopPropagation();
    this.finish();
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.points.length) return;
    this.cursor = this.toCanvasPoint(e);
    this.renderPreview();
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.ownsKey(e)) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      // Excalidraw semantics: Escape COMMITS what is there (undo removes it); it only
      // cancels while no line exists yet.
      if (this.points.length >= 2) this.finish();
      else this.cancel();
    } else if (e.key === "Enter" || this.savesWithSpace(e)) {
      e.preventDefault();
      e.stopPropagation();
      this.finish();
    }
  };

  private renderPreview(): void {
    this.clearPreview();
    if (!this.points.length) return;
    const layer = this.canvas.getLayer("event-storming-draw-preview", 1000);
    const group = svgCreate("g");
    const pts = this.cursor ? [...this.points, this.cursor] : this.points;
    svgAppend(
      group,
      svgAttr(svgCreate("polyline"), {
        points: pts.map((p) => `${p.x},${p.y}`).join(" "),
        fill: "none",
        stroke: DRAWING_INK,
        "stroke-width": 2,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "stroke-dasharray": "5 4",
      }),
    );
    // First point = "close the shape here", last point = "finish the line here".
    const first = this.points[0]!;
    svgAppend(
      group,
      svgAttr(svgCreate("circle"), {
        cx: first.x,
        cy: first.y,
        r: this.points.length >= 3 ? 5 : 3,
        fill: COLORS.paper,
        stroke: DRAWING_INK,
        "stroke-width": 1.5,
      }),
    );
    if (this.points.length >= 2) {
      const last = this.points[this.points.length - 1]!;
      svgAppend(
        group,
        svgAttr(svgCreate("circle"), {
          cx: last.x,
          cy: last.y,
          r: 5,
          fill: COLORS.paper,
          stroke: DRAWING_INK,
          "stroke-width": 1.5,
        }),
      );
    }
    svgAppend(layer, group);
    this.layer = group;
  }

  private clearPreview(): void {
    if (this.layer) {
      svgRemove(this.layer);
      this.layer = null;
    }
  }

  private static distance(a: Point, b: Point): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
}
