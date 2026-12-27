import { append as svgAppend, attr as svgAttr, create as svgCreate } from "tiny-svg";
import type { Point } from "diagram-js/lib/util/Types";
import { COLORS, COMPONENT_RADIUS, ANCHOR_ICON_SIZE, PIPELINE_ANCHOR_SIZE } from "./styles.js";
import { SvgMarks } from "./SvgMarks.js";
import type { WardleyConnection, WardleyShape } from "../model/index.js";
import { WardleyLayouter } from "../layout/index.js";

/** The marks of a dependency or a flow link. */
export class ConnectionDrawing {
  readonly #connection: WardleyConnection;

  constructor(connection: WardleyConnection) {
    this.#connection = connection;
  }

  draw(visuals: SVGElement): SVGElement {
    const conn = this.#connection;
    const marks = new SvgMarks(visuals);
    const isFlow = conn.wardleyType === "flow";
    const color = isFlow ? COLORS.flow : COLORS.dependency;
    const [start, end] = this.#endpoints();

    const path = svgAttr(svgCreate("polyline"), {
      points: `${start.x},${start.y} ${end.x},${end.y}`,
      fill: "none",
      stroke: color,
      "stroke-width": isFlow ? 2.5 : 1.5,
      "stroke-linecap": "round",
    });
    svgAppend(visuals, path);

    // Canon: dependencies are plain lines WITHOUT an arrowhead (direction follows from the value
    // chain, concept doc §8.3); only flow links carry arrowheads (bidirectional: on both ends).
    if (isFlow) {
      marks.arrow(start, end, color, { length: 11, width: 5 });
      if (conn.bidirectional) marks.arrow(end, start, color, { length: 11, width: 5 });
    }
    const mx = (start.x + end.x) / 2;
    const my = (start.y + end.y) / 2;
    if (isFlow && conn.flowValue) {
      marks.label(
        conn.flowValue,
        { x: mx, y: my - 5 },
        { attrs: { "text-anchor": "middle", "font-size": 11, fill: COLORS.flow } },
      );
    }
    // Link annotation (`; …`) at the midpoint (a bit lower if a flow value is also present).
    if (conn.linkLabel) {
      marks.label(
        conn.linkLabel,
        { x: mx, y: my + (conn.flowValue ? 12 : -4) },
        {
          attrs: {
            "text-anchor": "middle",
            "font-size": 11,
            "font-style": "italic",
            fill: COLORS.axisText,
          },
        },
      );
    }
    return path;
  }

  /**
   * Connection endpoints from the CURRENT node centers, cropped at their boundary
   * (BPMN look: line ends at the edge, arrowhead visible — independent of z-order, and
   * correct after moving, since recomputed on every render).
   */
  #endpoints(): [Point, Point] {
    const conn = this.#connection;
    const s = conn.source as unknown as WardleyShape | undefined;
    const t = conn.target as unknown as WardleyShape | undefined;
    const wp = conn.waypoints;
    if (!s || !t) {
      const a = wp[0] ?? { x: 0, y: 0 };
      return [a, wp[wp.length - 1] ?? a];
    }
    const sc = WardleyLayouter.connectionAnchorOf(s);
    const tc = WardleyLayouter.connectionAnchorOf(t);
    const dx = tc.x - sc.x;
    const dy = tc.y - sc.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const sr = ConnectionDrawing.#radiusOf(s);
    const tr = ConnectionDrawing.#radiusOf(t);
    if (dist <= sr + tr + 2) return [sc, tc];
    return [
      { x: sc.x + ux * sr, y: sc.y + uy * sr },
      { x: tc.x - ux * tr, y: tc.y - uy * tr },
    ];
  }

  /** Effective radius of a node for cropping the connection at its boundary. */
  static #radiusOf(s: WardleyShape): number {
    if (s.wardleyType === "component") return COMPONENT_RADIUS + 2;
    if (s.wardleyType === "anchor") return ANCHOR_ICON_SIZE / 2 + 1;
    if (s.wardleyType === "pipeline") return PIPELINE_ANCHOR_SIZE / 2 + 2;
    return Math.min(s.width, s.height) / 2;
  }
}
