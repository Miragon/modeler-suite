/** Where each element's text is laid out, for the renderer and the label editor on top of it. */

import { TEAM_TYPE_SPECS } from "@miragon/team-topologies-schema-model";
import {
  isTtAnnotation,
  isTtFlow,
  isTtInteraction,
  type TtElement,
  type TtInteraction,
  type TtTeam,
} from "../model/index.js";
import { MIRAGON } from "../theme/index.js";
import { Colour } from "./colour.js";
import { FONT, INK, INK_MUTED } from "./styles.js";
import { TextMetrics } from "./text-metrics.js";

/** Horizontal padding between a shape's outline and its centred label. */
const LABEL_INSET = 10;
const ANNOTATION_PADDING = { left: 10, right: 6, top: 6, bottom: 6 };
export const LINE_HEIGHT = 1.2;

export interface LabelBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LabelLayout {
  /** The area the text is laid out in, relative to the element's top-left corner. */
  box: LabelBox;
  /** `center`: centred both ways (shape labels). `left-top`: flows from the top-left (annotations). */
  align: "center" | "left-top";
  fontSize: number;
  fontWeight: string;
  letterSpacingEm?: number;
  fill: string;
}

/** WCAG AA for body text. */
const MIN_TEXT_CONTRAST = 4.5;

export class LabelPlacement {
  readonly #element: TtElement;

  constructor(element: TtElement) {
    this.#element = element;
  }

  /** Schwarz while readable (every official notation fill), weiss on dark custom fills. */
  static #readableTextColour(fill: string): string {
    const fillColour = Colour.ofHex(fill);
    const ink = Colour.ofHex(INK);
    const paper = Colour.ofHex(MIRAGON.weiss);
    if (!fillColour || !ink || !paper) return INK;
    const inkContrast = ink.contrastWith(fillColour);
    if (inkContrast >= MIN_TEXT_CONTRAST) return INK;
    return paper.contrastWith(fillColour) > inkContrast ? MIRAGON.weiss : INK;
  }

  static #shapeTextColour(element: TtTeam | TtInteraction): string {
    if (isTtInteraction(element))
      return LabelPlacement.#readableTextColour(Colour.interactionPaint(element).fill);
    const spec = TEAM_TYPE_SPECS[element.teamType] ?? TEAM_TYPE_SPECS["stream-aligned"];
    return LabelPlacement.#readableTextColour(element.fill ?? spec.fill);
  }

  /** Width of the flow arrow's head; the label stays on the shaft. */
  static flowHeadWidth(width: number, height: number): number {
    return Math.min(width * 0.16, height * 1.1);
  }

  layout(): LabelLayout {
    const element = this.#element;
    const width = Math.max(element.width, 1);
    const height = Math.max(element.height, 1);

    if (isTtAnnotation(element)) {
      return {
        box: {
          x: ANNOTATION_PADDING.left,
          y: ANNOTATION_PADDING.top,
          width: Math.max(width - ANNOTATION_PADDING.left - ANNOTATION_PADDING.right, 1),
          height: Math.max(height - ANNOTATION_PADDING.top - ANNOTATION_PADDING.bottom, 1),
        },
        align: "left-top",
        fontSize: FONT.annotation,
        fontWeight: "400",
        fill: INK,
      };
    }

    if (isTtFlow(element)) {
      const shaftWidth = width - LabelPlacement.flowHeadWidth(width, height);
      return {
        box: { x: LABEL_INSET, y: 0, width: shaftWidth - 2 * LABEL_INSET, height },
        align: "center",
        fontSize: FONT.small,
        fontWeight: "600",
        letterSpacingEm: 0.06,
        fill: INK_MUTED,
      };
    }

    return {
      box: { x: LABEL_INSET, y: 0, width: width - 2 * LABEL_INSET, height },
      align: "center",
      fontSize: isTtInteraction(element) ? FONT.small : FONT.label,
      fontWeight: "600",
      fill: LabelPlacement.#shapeTextColour(element),
    };
  }

  /** Greedy word-wrap like a text box; a word wider than a line stands alone. */
  static wrap(text: string, maxWidth: number, measure: (line: string) => number): string[] {
    const paragraphs = text.split(/\r?\n/);
    const lines: string[] = [];
    for (const paragraph of paragraphs) {
      const words = paragraph.split(/\s+/).filter(Boolean);
      let current = "";
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (current && measure(candidate) > maxWidth) {
          lines.push(current);
          current = word;
        } else {
          current = candidate;
        }
      }
      lines.push(current);
    }
    while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
    while (lines.length > 0 && lines[0] === "") lines.shift();
    return lines;
  }

  /**
   * Wrapped by the glyph widths the canvas draws, like the editor's text area, so the breaks depend
   * on the browser's font and on the platform (Chromium on Linux rounds every advance to a pixel).
   */
  static lines(text: string, layout: LabelLayout): string[] {
    const metrics = new TextMetrics(layout);
    return LabelPlacement.wrap(text, layout.box.width, (line) => metrics.width(line));
  }

  /**
   * The wrapped label's box relative to the element, measured at zoom 1; it may reach past the
   * shape, which the editor does not grow.
   */
  textBox(): LabelBox | undefined {
    const layout = this.layout();
    const { box, fontSize } = layout;
    const lines = LabelPlacement.lines(this.#element.ttLabel ?? "", layout);
    if (lines.length === 0) return undefined;
    const metrics = new TextMetrics(layout);
    const width = Math.max(...lines.map((line) => metrics.width(line)));
    const height = lines.length * fontSize * LINE_HEIGHT;
    if (layout.align === "left-top") return { x: box.x, y: box.y, width, height };
    return {
      x: box.x + (box.width - width) / 2,
      y: box.y + (box.height - height) / 2,
      width,
      height,
    };
  }
}
