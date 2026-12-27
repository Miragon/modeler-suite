import BaseRenderer from "diagram-js/lib/draw/BaseRenderer";
import { append as svgAppend, create as svgCreate, attr as svgAttr } from "tiny-svg";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { ElementLike, ShapeLike, ConnectionLike } from "diagram-js/lib/model/Types";
import type { Point } from "diagram-js/lib/util/Types";
import {
  COLORS,
  DRAWING_INK,
  FONT,
  NOTE_BULLET_INDENT,
  NOTE_STYLE,
  PROVISIONAL_STICKY,
  STICKY_CHAR_WIDTH,
  STICKY_LINE_HEIGHT,
  STICKY_PADDING,
  STICKY_RADIUS,
  STICKY_SHADOW,
  STICKY_STYLES,
} from "./styles.js";
import { StickyFill } from "./contrast.js";
import { parseNoteMarkdown, type NoteLine, type NoteRun } from "./note-markdown.js";
import {
  HOTSPOT_ROTATION_DEG,
  LINK_LABEL_FONT_SIZE,
  LINK_LABEL_TEXT_RENDERING,
  ArrowGeometry,
} from "./extent.js";
import {
  isEventStormingConnection,
  isEventStormingShape,
  isStickyKind,
  type EventStormingConnection,
  type EventStormingShape,
} from "../model/index.js";
import type { EventStormingViewOptions } from "../view-options/index.js";

/** BaseRenderer default is 1000; 1500 wins the render.shape/render.connection event. */
const RENDER_PRIORITY = 1500;

/** Class of the small kind caption at a sticky's bottom (selector contract for tests/e2e). */
export const KIND_CAPTION_CLASS = "event-storming-kind-caption";

// Small and light, so the caption never competes with the label. The label's colour: a grey would
// fall below 4.5:1 on the hotspot fill.
const CAPTION_FONT_SIZE = 9;
const CAPTION_FONT_WEIGHT = 300;
/** Caption baseline sits this many px above the sticky's bottom edge. */
const CAPTION_BOTTOM_OFFSET = 7;

/** Soft drop shadow that makes stickies read as paper on the board (defs id, per canvas SVG). */
const STICKY_SHADOW_FILTER_ID = "event-storming-sticky-shadow";

type Attrs = Record<string, string | number>;

export default class EventStormingRenderer extends BaseRenderer {
  static $inject = ["eventBus", "eventStormingViewOptions"];

  constructor(
    eventBus: EventBus,
    private readonly viewOptions: EventStormingViewOptions,
  ) {
    super(eventBus, RENDER_PRIORITY);
  }

  override canRender(element: ElementLike): boolean {
    return isEventStormingShape(element) || isEventStormingConnection(element);
  }

  override drawShape(visuals: SVGElement, element: ShapeLike): SVGElement {
    const shape = element as unknown as EventStormingShape;
    if (shape.eventStormingType === "drawing") return this.drawDrawing(visuals, shape);
    return this.drawSticky(visuals, shape);
  }

  private drawDrawing(visuals: SVGElement, shape: EventStormingShape): SVGElement {
    const pts = shape.drawingPoints ?? [];
    const dash =
      shape.strokeStyle === "dashed" ? "8 5" : shape.strokeStyle === "dotted" ? "2 4" : undefined;
    const path = svgAttr(svgCreate(shape.closed ? "polygon" : "polyline"), {
      points: pts.map((p) => `${p.x},${p.y}`).join(" "),
      fill: "none",
      stroke: shape.color ?? DRAWING_INK,
      "stroke-width": 2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      ...(dash ? { "stroke-dasharray": dash } : {}),
    });
    svgAppend(visuals, path);
    return path;
  }

  /**
   * A rounded rectangle with the label wrapped inside. A user-picked `color` replaces the kind's
   * fill and turns the text black or white; the border stays the kind's, so the type stays visible.
   */
  private drawSticky(visuals: SVGElement, shape: EventStormingShape): SVGElement {
    const kind = shape.eventStormingType;
    const style = isStickyKind(kind) ? STICKY_STYLES[kind] : NOTE_STYLE;
    // A provisional (blank append) sticky renders as a neutral dashed shell — its placeholder
    // kind must not leak: no kind colors, no caption, no text (the label is empty anyway).
    const provisional = shape.provisional === true;

    // Hotspots are tilted like a hastily slapped-on sticky; rotate the whole visual group
    // around the center so rect and text stay together.
    let parent = visuals;
    if (kind === "hotspot") {
      const group = svgAttr(svgCreate("g"), {
        transform: `rotate(${HOTSPOT_ROTATION_DEG} ${shape.width / 2} ${shape.height / 2})`,
      });
      svgAppend(visuals, group);
      parent = group;
    }

    const fill = shape.color ?? style.fill;
    const rect = svgAttr(svgCreate("rect"), {
      x: 0,
      y: 0,
      width: Math.max(shape.width, 1),
      height: Math.max(shape.height, 1),
      rx: STICKY_RADIUS,
      fill: provisional ? PROVISIONAL_STICKY.fill : fill,
      stroke: provisional ? PROVISIONAL_STICKY.stroke : style.stroke,
      "stroke-width": 1.5,
      ...(provisional ? { "stroke-dasharray": PROVISIONAL_STICKY.dash } : {}),
    });
    // Attribute (not tiny-svg attr, which routes `filter` into inline style) so exports carry it.
    if (EventStormingRenderer.ensureStickyShadowFilter(visuals)) {
      rect.setAttribute("filter", `url(#${STICKY_SHADOW_FILTER_ID})`);
    }
    svgAppend(parent, rect);

    if (provisional) return rect;

    const textColor = new StickyFill(fill).textColor();
    if (kind === "note") EventStormingRenderer.drawNoteText(parent, shape, textColor);
    else EventStormingRenderer.drawStickyText(parent, shape, textColor);

    // Small kind caption at the bottom — the 8 sticky kinds only (a note explains itself,
    // drawings never reach this method). Appended to `parent` so it tilts with a hotspot.
    if (isStickyKind(kind) && this.viewOptions.typeCaptionsVisible()) {
      const caption = EventStormingRenderer.label(
        STICKY_STYLES[kind].label,
        shape.width / 2,
        shape.height - CAPTION_BOTTOM_OFFSET,
        {
          "text-anchor": "middle",
          "font-size": CAPTION_FONT_SIZE,
          fill: textColor,
        },
      );
      // Plain attributes (tiny-svg attr routes `font-weight` into inline style): the class is
      // the test/e2e selector contract, and exports must carry both as-is.
      caption.setAttribute("class", KIND_CAPTION_CLASS);
      caption.setAttribute("font-weight", String(CAPTION_FONT_WEIGHT));
      svgAppend(parent, caption);
    }
    return rect;
  }

  override drawConnection(visuals: SVGElement, element: ConnectionLike): SVGElement {
    const conn = element as unknown as EventStormingConnection;
    const [start, end] = ArrowGeometry.of(conn).endpoints();

    const path = svgAttr(svgCreate("polyline"), {
      points: `${start.x},${start.y} ${end.x},${end.y}`,
      fill: "none",
      stroke: COLORS.arrow,
      "stroke-width": 1.5,
      "stroke-linecap": "round",
    });
    svgAppend(visuals, path);
    svgAppend(visuals, EventStormingRenderer.connectionArrow(start, end, COLORS.arrow));

    if (conn.linkLabel) {
      const anchor = ArrowGeometry.of(conn).labelAnchor();
      svgAppend(
        visuals,
        EventStormingRenderer.label(conn.linkLabel, anchor.x, anchor.y, {
          "text-anchor": "middle",
          "font-size": LINK_LABEL_FONT_SIZE,
          "font-style": "italic",
          "text-rendering": LINK_LABEL_TEXT_RENDERING,
          fill: COLORS.inkSoft,
        }),
      );
    }
    return path;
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

  /**
   * Puts the shadow filter into the SVG's defs once, so it travels into an export. False while the
   * group is not attached yet: a `filter="url(#…)"` to a missing def would hide the element.
   */
  private static ensureStickyShadowFilter(visuals: SVGElement): boolean {
    const svg = visuals.closest("svg");
    if (!svg) return false;
    if (svg.querySelector(`#${STICKY_SHADOW_FILTER_ID}`)) return true;
    const drop = svgAttr(svgCreate("feDropShadow"), {
      dx: 0,
      dy: STICKY_SHADOW.dy,
      stdDeviation: STICKY_SHADOW.blur,
      "flood-color": STICKY_SHADOW.color,
      "flood-opacity": STICKY_SHADOW.opacity,
    });
    // Widened filter region: the default -10%/120% box would clip the soft blur below the sticky.
    const filter = svgAttr(svgCreate("filter"), {
      id: STICKY_SHADOW_FILTER_ID,
      x: "-40%",
      y: "-40%",
      width: "180%",
      height: "180%",
    });
    svgAppend(filter, drop);
    const defs = svgCreate("defs");
    svgAppend(defs, filter);
    svg.insertBefore(defs, svg.firstChild);
    return true;
  }

  private static drawStickyText(
    parent: SVGElement,
    shape: EventStormingShape,
    color: string,
  ): void {
    const innerWidth = shape.width - 2 * STICKY_PADDING;
    const maxChars = Math.max(1, Math.floor(innerWidth / STICKY_CHAR_WIDTH));
    const maxLines = Math.max(
      1,
      Math.floor((shape.height - 2 * STICKY_PADDING) / STICKY_LINE_HEIGHT),
    );

    const wrap = new TextWrap(maxChars);
    const lines = (shape.eventStormingLabel ?? "")
      .split("\n")
      .flatMap((paragraph) => wrap.paragraph(paragraph))
      .slice(0, maxLines);

    const cx = shape.width / 2;
    // Center the block of lines vertically in the box (+4 ~ baseline offset for 13px).
    const y0 = shape.height / 2 - ((lines.length - 1) * STICKY_LINE_HEIGHT) / 2 + 4;
    lines.forEach((line, i) => {
      svgAppend(
        parent,
        EventStormingRenderer.label(line, cx, y0 + i * STICKY_LINE_HEIGHT, {
          "text-anchor": "middle",
          fill: color,
        }),
      );
    });
  }

  /**
   * A note's text as a small document: bold and italic runs, bullet lines with a hanging indent,
   * aligned per line and as a block inside `STICKY_PADDING`. Wrapping splits runs at the wrap
   * point, so their styling survives; overflowing rows are clipped.
   */
  private static drawNoteText(parent: SVGElement, shape: EventStormingShape, color: string): void {
    const innerWidth = shape.width - 2 * STICKY_PADDING;
    const maxChars = Math.max(1, Math.floor(innerWidth / STICKY_CHAR_WIDTH));
    const maxLines = Math.max(
      1,
      Math.floor((shape.height - 2 * STICKY_PADDING) / STICKY_LINE_HEIGHT),
    );

    const wrap = new TextWrap(maxChars);
    const rows = parseNoteMarkdown(shape.eventStormingLabel ?? "")
      .flatMap((line) => wrap.noteLine(line))
      .slice(0, maxLines);

    const horizontal = shape.alignHorizontal ?? "left";
    const vertical = shape.alignVertical ?? "top";
    const anchor = horizontal === "left" ? "start" : horizontal === "center" ? "middle" : "end";
    const blockHeight = rows.length * STICKY_LINE_HEIGHT;
    const blockTop =
      vertical === "top"
        ? STICKY_PADDING
        : vertical === "middle"
          ? (shape.height - blockHeight) / 2
          : shape.height - STICKY_PADDING - blockHeight;

    rows.forEach((row, i) => {
      // The hanging indent only exists as an x-offset when lines share a left edge; centered/right
      // rows are anchored like any other line (the '• ' marker still sticks to its row's start).
      const x =
        horizontal === "left"
          ? STICKY_PADDING + (row.indent ? NOTE_BULLET_INDENT : 0)
          : horizontal === "center"
            ? shape.width / 2
            : shape.width - STICKY_PADDING;
      const text = svgAttr(svgCreate("text"), {
        x,
        y: blockTop + i * STICKY_LINE_HEIGHT + NOTE_ROW_BASELINE,
        "font-family": FONT.family,
        "font-size": FONT.label,
        fill: color,
        "text-anchor": anchor,
      });
      const runs: NoteRun[] = row.marker
        ? [{ text: "• ", bold: false, italic: false }, ...row.runs]
        : row.runs;
      for (const run of runs) {
        const tspan = svgCreate("tspan");
        tspan.textContent = run.text;
        // Plain attributes (like the kind caption): exports and e2e selectors see them directly.
        if (run.bold) tspan.setAttribute("font-weight", "600");
        if (run.italic) tspan.setAttribute("font-style", "italic");
        svgAppend(text, tspan);
      }
      svgAppend(parent, text);
    });
  }

  private static label(content: string, x: number, y: number, attrs: Attrs = {}): SVGElement {
    const el = svgAttr(svgCreate("text"), {
      x,
      y,
      "font-family": FONT.family,
      "font-size": FONT.label,
      fill: COLORS.ink,
      ...attrs,
    });
    el.textContent = content;
    return el;
  }

  /** The arrowhead at `to`, 11px long and 10px wide. */
  private static connectionArrow(from: Point, to: Point, color: string): SVGElement {
    const len = 11;
    const w = 5;
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const bx = to.x - len * Math.cos(angle);
    const by = to.y - len * Math.sin(angle);
    const points =
      `${to.x},${to.y} ` +
      `${bx - w * Math.sin(angle)},${by + w * Math.cos(angle)} ` +
      `${bx + w * Math.sin(angle)},${by - w * Math.cos(angle)}`;
    return svgAttr(svgCreate("polygon"), { points, fill: color });
  }
}

/** The '• ' prefix in the estimate, as `plainNoteText` counts it, so the wrap fits `NoteBox`. */
const BULLET_PREFIX_CHARS = 2;

/** Baseline within a row: a middle-anchored block sits where the centred note layout put it. */
const NOTE_ROW_BASELINE = STICKY_LINE_HEIGHT / 2 + 4;

interface NoteRow {
  readonly runs: NoteRun[];
  /** First row of a bullet line — rendered with the leading '• ' marker. */
  readonly marker: boolean;
  /** Wrapped continuation row of a bullet line — keeps the hanging indent (left alignment). */
  readonly indent: boolean;
}

/** Word wrap of sticky and note text into the rows the box holds. */
class TextWrap {
  readonly #maxChars: number;

  constructor(maxChars: number) {
    this.#maxChars = maxChars;
  }

  /** Word-wraps one paragraph to `maxChars` (estimated monospace-ish width, like NoteBox.metrics). */
  paragraph(paragraph: string): string[] {
    const maxChars = this.#maxChars;
    const words = paragraph.split(/\s+/).filter((w) => w.length);
    if (!words.length) return [""];
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      // Hard-break unbreakable over-long words (e.g. PascalCase identifiers) into maxChars chunks —
      // an over-wide single line would spill outside the fixed sticky box.
      if (word.length > maxChars) {
        if (current) lines.push(current);
        let rest = word;
        while (rest.length > maxChars) {
          lines.push(rest.slice(0, maxChars));
          rest = rest.slice(maxChars);
        }
        current = rest;
        continue;
      }
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= maxChars || !current) current = candidate;
      else {
        lines.push(current);
        current = word;
      }
    }
    lines.push(current);
    return lines;
  }

  /** Wraps one markdown line into rows; bullet rows reserve the '• ' prefix in their budget. */
  noteLine(line: NoteLine): NoteRow[] {
    const budget = Math.max(1, this.#maxChars - (line.bullet ? BULLET_PREFIX_CHARS : 0));
    return TextWrap.#runs(line.runs, budget).map((runs, i) => ({
      runs,
      marker: line.bullet && i === 0,
      indent: line.bullet && i > 0,
    }));
  }

  /** Wraps styled runs along the wrap of their plain text; a run split there keeps its style. */
  static #runs(runs: NoteRun[], maxChars: number): NoteRun[][] {
    const plain = runs.map((run) => run.text).join("");
    if (plain.length <= maxChars) return [runs];
    return TextWrap.#ranges(plain, maxChars).map(([start, end]) =>
      TextWrap.#sliceRuns(runs, start, end),
    );
  }

  /**
   * Greedy word wrap as index ranges over the string, as `paragraph` wraps, so the run
   * offsets stay valid: whitespace collapses only at the wrap points.
   */
  static #ranges(plain: string, maxChars: number): Array<[number, number]> {
    const words = [...plain.matchAll(/\S+/g)];
    if (!words.length) return [[0, 0]];
    const rows: Array<[number, number]> = [];
    let start = -1;
    let end = -1;
    const flush = () => {
      if (start >= 0) rows.push([start, end]);
      start = end = -1;
    };
    for (const match of words) {
      let wordStart = match.index;
      const wordEnd = wordStart + match[0].length;
      if (match[0].length > maxChars) {
        flush();
        while (wordEnd - wordStart > maxChars) {
          rows.push([wordStart, wordStart + maxChars]);
          wordStart += maxChars;
        }
        start = wordStart;
        end = wordEnd;
        continue;
      }
      if (start < 0 || wordEnd - start <= maxChars) {
        if (start < 0) start = wordStart;
        end = wordEnd;
        continue;
      }
      flush();
      start = wordStart;
      end = wordEnd;
    }
    flush();
    return rows;
  }

  /** The runs overlapping [start, end) of the concatenated plain text, cut at the boundaries. */
  static #sliceRuns(runs: NoteRun[], start: number, end: number): NoteRun[] {
    const out: NoteRun[] = [];
    let offset = 0;
    for (const run of runs) {
      const runStart = offset;
      offset += run.text.length;
      const from = Math.max(start, runStart);
      const to = Math.min(end, offset);
      if (from >= to) continue;
      out.push({
        text: run.text.slice(from - runStart, to - runStart),
        bold: run.bold,
        italic: run.italic,
      });
    }
    return out;
  }
}
