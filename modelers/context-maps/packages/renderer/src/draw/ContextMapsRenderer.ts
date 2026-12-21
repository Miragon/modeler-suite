import BaseRenderer from "diagram-js/lib/draw/BaseRenderer";
import {
  append as svgAppend,
  create as svgCreate,
  attr as svgAttr,
  clear as svgClear,
} from "tiny-svg";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { ConnectionLike, ElementLike, ShapeLike } from "diagram-js/lib/model/Types";
import type { Point } from "diagram-js/lib/util/Types";
import {
  RELATIONSHIP_PATTERN_SPECS,
  SUBDOMAIN_TYPE_SPECS,
} from "@miragon/context-maps-schema-model";
import type { SubdomainType } from "@miragon/context-maps-schema-model";
import {
  CONTEXT_NAME_TOP,
  CONTEXT_TEAM_RESERVE,
  FONT,
  INK,
  PAPER,
  TT_RENDER_PRIORITY,
} from "./styles.js";
import { ContextColours } from "./contextColours.js";
import { RelationshipColours } from "./relationshipColours.js";
import { EndRoleChips } from "./endRoleChips.js";
import { LUCIDE, LUCIDE_STROKE_WIDTH } from "./lucide.js";
import { HAND_PATH, STAR_PATH, type GlyphPlacement } from "./subdomainGlyphs.js";
import { TEAM_ICON_SIZE, TYPE_LABEL, ContextLayout } from "./contextLayout.js";
import { CANVAS_TEXT } from "./textMetrics.js";
import { MIRAGON } from "../theme/index.js";
import {
  isCmContext,
  isCmElement,
  isCmRelationship,
  type CmContext,
  type CmRelationship,
} from "../model/index.js";

type Attrs = Record<string, string | number>;

/** One end of a relationship: where it meets its context, its direction letter and its roles. */
interface RelationshipEnd {
  readonly endpoint: Point;
  readonly toward: Point;
  readonly direction: string;
  readonly roles: readonly string[];
}

/** A symmetric pattern's chip: its abbreviation and colours. */
interface PatternChip {
  readonly label: string;
  readonly fill: string;
  readonly text: string;
  readonly border: string;
}

/** A role chip's box, centred on (cx, cy). */
interface ChipBox {
  readonly cx: number;
  readonly cy: number;
  readonly w: number;
  readonly h: number;
}

/** The context box a name is wrapped into. */
interface LabelBox {
  readonly w: number;
  readonly h: number;
  readonly hasTeam: boolean;
}

export default class ContextMapsRenderer extends BaseRenderer {
  static $inject = ["eventBus"];

  constructor(eventBus: EventBus) {
    super(eventBus, TT_RENDER_PRIORITY);
  }

  override canRender(element: ElementLike): boolean {
    return isCmElement(element);
  }

  override drawShape(visuals: SVGElement, element: ShapeLike): SVGElement {
    // diagram-js does not always clear the group before a redraw.
    svgClear(visuals);
    if (isCmContext(element)) return this.drawContext(visuals, element);
    const rect = svgAttr(svgCreate("rect"), {
      width: element.width,
      height: element.height,
      fill: MIRAGON.grau,
    });
    svgAppend(visuals, rect);
    return rect;
  }

  override drawConnection(visuals: SVGElement, connection: ConnectionLike): SVGElement {
    svgClear(visuals);
    if (isCmRelationship(connection)) return this.drawRelationship(visuals, connection);
    const line = svgAttr(svgCreate("polyline"), {
      points: (connection.waypoints ?? []).map((p) => `${p.x},${p.y}`).join(" "),
      fill: "none",
      stroke: INK,
    });
    svgAppend(visuals, line);
    return line;
  }

  override getShapePath(shape: ShapeLike): string {
    const { x, y, width, height } = shape;
    return `M${x},${y}l${width},0l0,${height}l${-width},0z`;
  }

  override getConnectionPath(connection: ConnectionLike): string {
    const wp = (connection.waypoints ?? []) as Point[];
    if (wp.length === 0) return "";
    return wp.map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x},${p.y}`).join("");
  }

  private drawContext(visuals: SVGElement, ctx: CmContext): SVGElement {
    const spec = ctx.subdomainType ? SUBDOMAIN_TYPE_SPECS[ctx.subdomainType] : undefined;
    const w = Math.max(ctx.width, 1);
    const h = Math.max(ctx.height, 1);
    const sw = 2;
    const i = sw / 2;
    const box = svgAttr(svgCreate("rect"), {
      x: i,
      y: i,
      width: w - sw,
      height: h - sw,
      rx: 8,
      ry: 8,
      fill: ContextColours.of(ctx).fill(),
      stroke: ContextColours.of(ctx).stroke(),
      "stroke-width": sw,
      "stroke-linejoin": "round",
    });
    svgAppend(visuals, box);

    this.appendLabel(
      visuals,
      ctx.cmLabel ?? "",
      { w, h, hasTeam: Boolean(ctx.team) },
      {
        "font-weight": "650",
        fill: ContextColours.of(ctx).name(),
      },
    );
    if (ctx.subdomainType && spec) {
      const badgeColour = ContextColours.of(ctx).badge();
      svgAppend(
        visuals,
        ContextMapsRenderer.#subdomainIcon(ctx.subdomainType, {
          cx: 15,
          cy: 15,
          size: 18,
          colour: badgeColour,
        }),
      );
      const badge = svgAttr(svgCreate("text"), {
        x: TYPE_LABEL.x,
        y: TYPE_LABEL.y,
        "font-family": FONT.family,
        "font-size": FONT.small,
        "font-weight": TYPE_LABEL.fontWeight,
        fill: badgeColour,
        "text-anchor": "start",
        "dominant-baseline": "central",
        "letter-spacing": `${TYPE_LABEL.letterSpacingEm}em`,
      });
      badge.textContent = spec.label;
      svgAppend(visuals, badge);
    }
    if (ctx.team) {
      const row = ContextLayout.teamRow(w, h, ctx.team);
      const teamColour = ContextColours.of(ctx).team();
      const icon = ContextMapsRenderer.#teamGlyph(
        row.iconCenterX,
        row.centerY,
        TEAM_ICON_SIZE,
        teamColour,
      );
      svgAttr(icon, { class: "cm-team" });
      svgAppend(visuals, icon);

      const team = svgAttr(svgCreate("text"), {
        class: "cm-team",
        x: row.textX,
        y: row.centerY,
        "font-family": FONT.family,
        "font-size": FONT.small,
        fill: teamColour,
        "text-anchor": "start",
        "dominant-baseline": "central",
      });
      team.textContent = ctx.team;
      svgAppend(visuals, team);
    }
    return box;
  }

  private drawRelationship(visuals: SVGElement, rel: CmRelationship): SVGElement {
    const spec =
      RELATIONSHIP_PATTERN_SPECS[rel.pattern] ?? RELATIONSHIP_PATTERN_SPECS["upstream-downstream"];
    const wp = (rel.waypoints ?? []) as Point[];
    const dash = spec.dash;
    const line = svgAttr(svgCreate("polyline"), {
      points: wp.map((p) => `${p.x},${p.y}`).join(" "),
      fill: "none",
      stroke: spec.stroke,
      "stroke-width": spec.strokeWidth,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
      ...(dash ? { "stroke-dasharray": dash } : {}),
    });
    svgAppend(visuals, line);

    if (wp.length >= 2) {
      const src = wp[0];
      const tgt = wp[wp.length - 1];
      const upRoles = rel.upstreamRoles ?? [];
      const downRoles = rel.downstreamRoles ?? [];

      if (spec.symmetric) {
        const mx = (src.x + tgt.x) / 2;
        const my = (src.y + tgt.y) / 2;
        const chip = RelationshipColours.patternChip(spec);
        this.chip(visuals, { x: mx, y: my }, { label: spec.abbreviation, ...chip });
      } else {
        // Customer-supplier writes S and C instead of U and D.
        const cs = rel.pattern === "customer-supplier";
        this.endMarkers(visuals, {
          endpoint: src,
          toward: tgt,
          direction: cs ? "S" : "U",
          roles: upRoles,
        });
        this.endMarkers(visuals, {
          endpoint: tgt,
          toward: src,
          direction: cs ? "C" : "D",
          roles: downRoles,
        });
      }
    }
    return line;
  }

  private endMarkers(
    visuals: SVGElement,
    { endpoint, toward, direction, roles }: RelationshipEnd,
  ): void {
    const dx = toward.x - endpoint.x;
    const dy = toward.y - endpoint.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;

    const letterDist = 11;
    const dirColor = new RelationshipColours(direction).directionLetter();
    const letter = svgAttr(svgCreate("text"), {
      x: endpoint.x + ux * letterDist,
      y: endpoint.y + uy * letterDist,
      "font-family": FONT.family,
      "font-size": FONT.small + 1,
      "font-weight": "800",
      fill: dirColor,
      stroke: PAPER,
      "stroke-width": 3,
      "paint-order": "stroke",
      "text-anchor": "middle",
      "dominant-baseline": "central",
    });
    letter.textContent = direction;
    svgAppend(visuals, letter);

    const layout = EndRoleChips.at(endpoint, toward, direction, roles);
    if (!layout) return;
    const { box, center, chipWidths: widths, chipHeight: chipH, innerWidth: innerW, gap } = layout;
    const cy = center.y;

    const parent = svgAttr(svgCreate("rect"), {
      class: "cm-role-frame",
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      rx: 6,
      ry: 6,
      fill: PAPER,
      "fill-opacity": 0.96,
      stroke: MIRAGON.linie,
      "stroke-width": 1,
    });
    svgAppend(visuals, parent);

    let x = center.x - innerW / 2;
    roles.forEach((role, i) => {
      const w = widths[i];
      this.miniChip(visuals, { cx: x + w / 2, cy, w, h: chipH }, role);
      x += w + gap;
    });
  }

  private miniChip(visuals: SVGElement, { cx, cy, w, h }: ChipBox, text: string): void {
    const fill = new RelationshipColours(text).markFill();
    const bg = svgAttr(svgCreate("rect"), {
      class: "cm-role-chip",
      x: cx - w / 2,
      y: cy - h / 2,
      width: w,
      height: h,
      rx: 3,
      ry: 3,
      fill,
      stroke: fill,
      "stroke-width": 1,
    });
    svgAppend(visuals, bg);
    const t = svgAttr(svgCreate("text"), {
      x: cx,
      y: cy,
      "font-family": FONT.family,
      "font-size": FONT.small,
      "font-weight": "700",
      fill: new RelationshipColours(text).markText(),
      "text-anchor": "middle",
      "dominant-baseline": "central",
    });
    t.textContent = text;
    svgAppend(visuals, t);
  }

  private chip(
    visuals: SVGElement,
    { x: cx, y: cy }: Point,
    { label: text, fill: bgFill, text: textFill, border }: PatternChip,
  ): void {
    if (!text) return;
    const padX = 6;
    const charW = FONT.small * 0.64;
    const w = text.length * charW + padX * 2;
    const h = FONT.small + 8;
    const bg = svgAttr(svgCreate("rect"), {
      class: "cm-pattern-chip",
      x: cx - w / 2,
      y: cy - h / 2,
      width: w,
      height: h,
      rx: 4,
      ry: 4,
      fill: bgFill,
      stroke: border,
      "stroke-width": 1,
      ...(bgFill === PAPER ? { "fill-opacity": 0.95 } : {}),
    });
    svgAppend(visuals, bg);
    const t = svgAttr(svgCreate("text"), {
      x: cx,
      y: cy,
      "font-family": FONT.family,
      "font-size": FONT.small,
      "font-weight": "700",
      fill: textFill,
      "text-anchor": "middle",
      "dominant-baseline": "central",
    });
    t.textContent = text;
    svgAppend(visuals, t);
  }

  /** At a fixed offset below the type header; lines past the box go, the last kept one ellipsized. */
  private appendLabel(
    visuals: SVGElement,
    text: string,
    { w, h, hasTeam }: LabelBox,
    attrs: Attrs,
  ): void {
    const fontSize =
      typeof attrs["font-size"] === "number" ? (attrs["font-size"] as number) : FONT.label;
    const fontWeight = String(attrs["font-weight"] ?? "400");
    const maxWidth = w - 20;
    let lines = ContextMapsRenderer.#wrapLabel(text, maxWidth, fontSize, fontWeight);
    const lineHeight = fontSize * 1.2;
    const available = h - CONTEXT_NAME_TOP - (hasTeam ? CONTEXT_TEAM_RESERVE : 8);
    const maxLines = Math.max(1, Math.floor(available / lineHeight));
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = ContextMapsRenderer.#ellipsize(
        lines[maxLines - 1],
        maxWidth,
        fontSize,
        fontWeight,
      );
    }
    const startY = CONTEXT_NAME_TOP + lineHeight / 2;
    lines.forEach((ln, idx) => {
      const t = svgAttr(svgCreate("text"), {
        // `cm-name` lets the direct-editing marker hide the rendered name.
        class: "cm-name",
        x: w / 2,
        y: startY + idx * lineHeight,
        "font-family": FONT.family,
        "font-size": fontSize,
        fill: INK,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        ...attrs,
      });
      t.textContent = ln;
      svgAppend(visuals, t);
    });
  }

  static #subdomainIcon(
    type: SubdomainType,
    { cx, cy, size, colour: color }: GlyphPlacement,
  ): SVGElement {
    if (type === "generic") {
      const g = svgCreate("g");
      const c = svgAttr(svgCreate("circle"), {
        cx,
        cy,
        r: size / 2 - 1,
        fill: "none",
        stroke: color,
        "stroke-width": 1.6,
        "stroke-dasharray": "2.2 2.2",
      });
      svgAppend(g, c);
      return g;
    }
    const scale = size / 24;
    // Material draws the hand upright.
    const rot = type === "supporting" ? " rotate(90 12 12)" : "";
    const g = svgCreate("g");
    svgAttr(g, {
      transform: `translate(${cx - 12 * scale} ${cy - 12 * scale}) scale(${scale})${rot}`,
    });
    const path = svgAttr(svgCreate("path"), {
      d: type === "core" ? STAR_PATH : HAND_PATH,
      fill: color,
    });
    svgAppend(g, path);
    return g;
  }

  static #teamGlyph(cx: number, cy: number, size: number, colour: string): SVGElement {
    const scale = size / 24;
    return svgAttr(svgCreate(`<g>${LUCIDE.users}</g>`), {
      transform: `translate(${cx - 12 * scale} ${cy - 12 * scale}) scale(${scale})`,
      fill: "none",
      stroke: colour,
      "stroke-width": LUCIDE_STROKE_WIDTH,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    });
  }

  static #ellipsize(line: string, maxWidth: number, fontSize: number, fontWeight: string): string {
    let kept = line;
    while (kept && CANVAS_TEXT.width(`${kept}…`, fontSize, fontWeight) > maxWidth) {
      kept = kept.slice(0, -1).trimEnd();
    }
    return `${kept}…`;
  }

  /** Wraps within each of the author's own line breaks. */
  static #wrapLabel(
    text: string,
    maxWidth: number,
    fontSize: number,
    fontWeight: string,
  ): string[] {
    const paragraphs = text.split("\n");
    if (paragraphs.every((paragraph) => paragraph.trim() === "")) return [];
    return paragraphs.flatMap((paragraph) => {
      const lines = ContextMapsRenderer.#wrapParagraph(paragraph, maxWidth, fontSize, fontWeight);
      // An intentionally blank line keeps its vertical space.
      return lines.length ? lines : [""];
    });
  }

  static #wrapParagraph(
    text: string,
    maxWidth: number,
    fontSize: number,
    fontWeight: string,
  ): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    const fits = (candidate: string) =>
      CANVAS_TEXT.width(candidate, fontSize, fontWeight) <= maxWidth;
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (fits(candidate)) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      // Breaks a long word as the editor's break-word does.
      let rest = word;
      while (rest && !fits(rest)) {
        let low = 1;
        let high = rest.length - 1;
        while (low < high) {
          const mid = Math.ceil((low + high) / 2);
          if (fits(rest.slice(0, mid))) low = mid;
          else high = mid - 1;
        }
        lines.push(rest.slice(0, low));
        rest = rest.slice(low);
      }
      current = rest;
    }
    if (current) lines.push(current);
    return lines;
  }
}
