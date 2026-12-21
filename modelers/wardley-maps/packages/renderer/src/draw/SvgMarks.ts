import { append as svgAppend, attr as svgAttr, create as svgCreate } from "tiny-svg";
import type { Point } from "diagram-js/lib/util/Types";
import { COLORS, FONT } from "./styles.js";
import { ShapeLabels, LABEL_LINE_HEIGHT, type LineGrowth } from "./label-layout.js";

export type Attrs = Record<string, string | number>;

export interface LineEnds {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/**
 * How a label draws. A paper halo (paint-order: stroke) keeps it legible over lines and bands;
 * `halo: false` drops it, as for an annotation's number on its filled marker. With `growth` the
 * content is a name whose line breaks make lines of their own (one `<tspan>` each, so it stays a
 * single text for dragging and editing), and the label's `y` is the baseline of a name of one line.
 */
export interface LabelStyle {
  readonly attrs?: Attrs;
  readonly halo?: boolean;
  readonly growth?: LineGrowth;
}

/** The marks of one element, appended to the group it draws into. */
export class SvgMarks {
  readonly #group: SVGElement;

  constructor(group: SVGElement) {
    this.#group = group;
  }

  add<T extends SVGElement>(mark: T): T {
    svgAppend(this.#group, mark);
    return mark;
  }

  circle(center: Point, radius: number, attrs: Attrs): SVGElement {
    return this.add(
      svgAttr(svgCreate("circle"), {
        cx: center.x,
        cy: center.y,
        r: radius,
        "stroke-width": 1,
        ...attrs,
      }),
    );
  }

  line({ x1, y1, x2, y2 }: LineEnds, attrs: Attrs): SVGElement {
    return this.add(svgAttr(svgCreate("line"), { x1, y1, x2, y2, ...attrs }));
  }

  label(
    content: string,
    at: Point,
    { attrs = {}, halo = true, growth }: LabelStyle = {},
  ): SVGElement {
    const { x, y } = at;
    const lines = growth ? ShapeLabels.nameLines(content) : [content];
    const firstLineY = growth ? ShapeLabels.firstLineBaseline(y, lines.length, growth) : y;
    const haloAttrs: Attrs = halo
      ? {
          stroke: COLORS.paper,
          "stroke-width": 3.5,
          "paint-order": "stroke",
          "stroke-linejoin": "round",
        }
      : {};
    const el = svgAttr(svgCreate("text"), {
      x,
      y: firstLineY,
      "font-family": FONT.family,
      "font-size": FONT.label,
      fill: COLORS.ink,
      ...haloAttrs,
      ...attrs,
    });
    if (lines.length === 1) {
      el.textContent = lines[0]!;
      return this.add(el);
    }
    lines.forEach((line, index) => {
      const row = svgAttr(svgCreate("tspan"), { x, y: firstLineY + index * LABEL_LINE_HEIGHT });
      row.textContent = line;
      svgAppend(el, row);
    });
    return this.add(el);
  }

  /** An arrowhead at `to`, pointing away from `from`. */
  arrow(from: Point, to: Point, color: string, { length = 10, width = 5 } = {}): SVGElement {
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const bx = to.x - length * Math.cos(angle);
    const by = to.y - length * Math.sin(angle);
    const points =
      `${to.x},${to.y} ` +
      `${bx - width * Math.sin(angle)},${by + width * Math.cos(angle)} ` +
      `${bx + width * Math.sin(angle)},${by - width * Math.cos(angle)}`;
    return this.add(svgAttr(svgCreate("polygon"), { points, fill: color }));
  }
}
