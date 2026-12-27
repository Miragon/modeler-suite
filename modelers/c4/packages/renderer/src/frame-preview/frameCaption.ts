import type { Box } from "@miragon/c4-schema-model";
import { LUCIDE_STROKE_WIDTH, TRIANGLE_ALERT_NODES } from "../draw/index.js";
import { Svg } from "../draw/index.js";
import type { SceneBoundary, SceneGroup } from "../model/index.js";
import { TextLayout } from "../draw/index.js";
import { TextMetrics } from "../draw/index.js";
import { ChipPlace, type ChipSurroundings } from "./chipPlace.js";

const FRAME_CAPTION_CLASS = "c4-frame-preview-caption";
const FRAME_WARNING_CHIP_CLASS = "c4-frame-preview-chip";

const CHIP_FONT = TextMetrics.canvasFont(12, 500, 1.2);
const CHIP_HEIGHT = 24;
const CHIP_PADDING = 8;
const CHIP_ICON = 14;
const CHIP_GAP = 6;
/** Between the chip and the frame's top edge it names. */
const CHIP_OFFSET = 6;
const CHIP_RADIUS = 6;

/** The captions and the warning chip a frame preview draws into its parent. */
export class FrameCaption {
  readonly #svg: Svg;

  constructor(parent: SVGElement) {
    this.#svg = new Svg(parent);
  }

  /**
   * A boundary's caption where its previewed frame will be, as the boundary draws it (name, type
   * line, bottom left): with several frames on the move, each still says which one it is.
   */
  appendBoundaryCaption(look: SceneBoundary, box: Box): void {
    for (const band of TextLayout.ofBoundary({ ...look, box }).bands) {
      this.#svg.appendBand(band, { x: 0, y: 0 }, `c4-band ${FRAME_CAPTION_CLASS}`);
    }
  }

  /** A group's name where its previewed frame will be, top left as the group draws it. */
  appendGroupCaption(look: SceneGroup, box: Box): void {
    for (const band of TextLayout.ofGroup({ ...look, box }).bands) {
      this.#svg.appendBand(band, { x: 0, y: 0 }, `c4-band ${FRAME_CAPTION_CLASS}`);
    }
  }

  /** "Overlaps Payment Provider", "Overlaps Payment Provider and 2 more". */
  static overlapText(names: readonly string[]): string {
    const [first, ...more] = names;
    if (first === undefined) return "";
    return more.length === 0 ? `Overlaps ${first}` : `Overlaps ${first} and ${more.length} more`;
  }

  /**
   * The warning's words and icon on a chip above the frame's top left (guide §3.3: a status never
   * shows by its colour alone): Lucide `triangle-alert` and what the frame would run over. With
   * `surroundings`, clear of the host's chrome (`chipPlace`).
   */
  appendWarningChip(
    frame: Box,
    text: string,
    options: { roomInside?: boolean; surroundings?: ChipSurroundings | undefined } = {},
  ): SVGGElement {
    const width =
      CHIP_PADDING +
      CHIP_ICON +
      CHIP_GAP +
      new TextMetrics(CHIP_FONT).textWidth(text) +
      CHIP_PADDING;
    const { x, y } = new ChipPlace({
      box: frame,
      roomInside: options.roomInside === true,
    }).topLeft({ width, height: CHIP_HEIGHT }, CHIP_OFFSET, options.surroundings);
    const chip = this.#svg.append(Svg.element("g", { class: FRAME_WARNING_CHIP_CLASS }));
    new Svg(chip).append(
      Svg.element("rect", {
        class: `${FRAME_WARNING_CHIP_CLASS}-ground`,
        x: x + 0.5,
        y: y + 0.5,
        width: width - 1,
        height: CHIP_HEIGHT - 1,
        rx: CHIP_RADIUS,
        "stroke-width": 1,
      }),
    );
    const scale = CHIP_ICON / 24;
    const icon = new Svg(chip).append(
      Svg.element("g", {
        class: `${FRAME_WARNING_CHIP_CLASS}-icon`,
        transform: `translate(${x + CHIP_PADDING} ${y + (CHIP_HEIGHT - CHIP_ICON) / 2}) scale(${scale})`,
        fill: "none",
        "stroke-width": LUCIDE_STROKE_WIDTH,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true",
      }),
    );
    for (const [tag, attributes] of TRIANGLE_ALERT_NODES) {
      new Svg(icon).append(Svg.element(tag as "path", attributes));
    }
    const label = new Svg(chip).append(
      Svg.element("text", {
        class: `${FRAME_WARNING_CHIP_CLASS}-text`,
        x: x + CHIP_PADDING + CHIP_ICON + CHIP_GAP,
        y: y + CHIP_HEIGHT / 2,
        "font-family": CHIP_FONT.family,
        "font-size": CHIP_FONT.size,
        "font-weight": CHIP_FONT.weight,
        "dominant-baseline": "central",
        "text-rendering": "geometricPrecision",
      }),
    );
    label.textContent = text;
    return chip;
  }
}
