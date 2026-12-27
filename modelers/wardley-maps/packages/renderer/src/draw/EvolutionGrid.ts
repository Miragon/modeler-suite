import {
  append as svgAppend,
  create as svgCreate,
  attr as svgAttr,
  clear as svgClear,
} from "tiny-svg";
import {
  drawnPlotLength,
  evolutionStage,
  DEFAULT_STAGE_BOUNDARIES,
  DEFAULT_EVOLUTION_LABELS,
  type Coordinate,
  type EvolutionStage,
  type MapConfig,
} from "@miragon/wardley-schema-model";
import type Canvas from "diagram-js/lib/core/Canvas";
import type { Point } from "diagram-js/lib/util/Types";
import { PLOT, COLORS, FONT } from "./styles.js";

const AXES_LAYER = "wardley-axes";
/** Value-chain end labels [bottom, top] unless the map sets `y-axis Label->Bottom->Top`. */
export const DEFAULT_Y_AXIS_END_LABELS: readonly [string, string] = ["Invisible", "Visible"];
/** Axis lines/arrowheads and margin texts — styling hooks, kept in the export's markup. */
const AXIS_CLASS = "wardley-axis";
const AXIS_TEXT_CLASS = "wardley-axis-text";

/**
 * Holds the SINGLE pixel<->normalized transform (guiding principle P7) and renders the
 * non-interactive axis/grid background into its own diagram-js layer (z below the
 * elements). The plot size is changeable at runtime via `config.size` ("scale map").
 */
export default class EvolutionGrid {
  static $inject = ["canvas"];

  private boundaries: readonly [number, number, number] = DEFAULT_STAGE_BOUNDARIES;
  private labels: readonly [string, string, string, string] = DEFAULT_EVOLUTION_LABELS;
  private yAxisLabel = "Value Chain";
  private yAxisEndLabels: readonly [string, string] = DEFAULT_Y_AXIS_END_LABELS;
  private plotWidth: number = PLOT.width;
  private plotHeight: number = PLOT.height;

  constructor(private readonly canvas: Canvas) {}

  configure(config: MapConfig): void {
    this.boundaries = config.stageBoundaries ?? DEFAULT_STAGE_BOUNDARIES;
    this.labels = config.evolutionLabels ?? DEFAULT_EVOLUTION_LABELS;
    this.yAxisLabel = config.yAxisLabel ?? "Value Chain";
    this.yAxisEndLabels = config.yAxisEndLabels ?? DEFAULT_Y_AXIS_END_LABELS;
    // A written size stays in the config as is; the grid draws it within the limits (NaN-safe).
    this.plotWidth = drawnPlotLength(config.size?.width, "width");
    this.plotHeight = drawnPlotLength(config.size?.height, "height");
  }

  /** Normalized -> diagram px (center of the node). */
  toCanvas(coord: Coordinate): Point {
    return {
      x: PLOT.marginLeft + coord.evolution * this.plotWidth,
      y: PLOT.marginTop + (1 - coord.visibility) * this.plotHeight,
    };
  }

  /** diagram px -> normalized, clamped to [0,1]. */
  fromCanvas(point: Point): Coordinate {
    return {
      evolution: EvolutionGrid.#clamp01((point.x - PLOT.marginLeft) / this.plotWidth),
      visibility: EvolutionGrid.#clamp01(1 - (point.y - PLOT.marginTop) / this.plotHeight),
    };
  }

  stageOf(evolution: number): EvolutionStage {
    return evolutionStage(evolution, this.boundaries);
  }

  /** The three stage boundaries (evolution values) — for snapping. */
  getBoundaries(): readonly [number, number, number] {
    return this.boundaries;
  }

  getPlotSize(): { width: number; height: number } {
    return { width: this.plotWidth, height: this.plotHeight };
  }

  /** Outer bounds including margins (for the initial viewbox). */
  outerBounds(): { x: number; y: number; width: number; height: number } {
    return {
      x: 0,
      y: 0,
      width: PLOT.marginLeft + this.plotWidth + PLOT.marginRight,
      height: PLOT.marginTop + this.plotHeight + PLOT.marginBottom,
    };
  }

  render(): void {
    const layer = this.canvas.getLayer(AXES_LAYER, -1);
    svgClear(layer);

    const left = PLOT.marginLeft;
    const top = PLOT.marginTop;
    const right = left + this.plotWidth;
    const bottom = top + this.plotHeight;

    svgAppend(
      layer,
      EvolutionGrid.#rect(
        { x: left, y: top, width: this.plotWidth, height: this.plotHeight },
        {
          fill: COLORS.plotBackground,
          stroke: COLORS.grid,
        },
      ),
    );

    this.#renderStages(layer, { left, top, right, bottom });
    this.#renderAxes(layer, { left, top, right, bottom });
  }

  /** The stage bands, the lines between them and their names below the plot. */
  #renderStages(layer: SVGElement, { left, top, bottom }: PlotEdges): void {
    const edges = [0, ...this.boundaries, 1];
    for (let i = 0; i < 4; i++) {
      const x0 = left + edges[i]! * this.plotWidth;
      const x1 = left + edges[i + 1]! * this.plotWidth;
      if (i % 2 === 1) {
        svgAppend(
          layer,
          EvolutionGrid.#rect(
            { x: x0, y: top, width: x1 - x0, height: this.plotHeight },
            {
              fill: COLORS.band,
              stroke: "none",
            },
          ),
        );
      }
      if (i > 0) {
        svgAppend(
          layer,
          EvolutionGrid.#line(
            { x1: x0, y1: top, x2: x0, y2: bottom },
            {
              stroke: COLORS.grid,
              "stroke-dasharray": "3 5",
            },
          ),
        );
      }
      const midX = (x0 + x1) / 2;
      svgAppend(
        layer,
        EvolutionGrid.#text(this.labels[i]!.toUpperCase(), midX, bottom + 18, {
          "text-anchor": "middle",
          "font-size": FONT.stage,
          "letter-spacing": "0.08em",
          fill: COLORS.axisText,
        }),
      );
    }
  }

  /** The evolution axis, the value-chain axis and their labels. */
  #renderAxes(layer: SVGElement, { left, top, right, bottom }: PlotEdges): void {
    svgAppend(
      layer,
      EvolutionGrid.#line(
        { x1: left, y1: bottom, x2: right + 10, y2: bottom },
        {
          stroke: COLORS.axis,
          class: AXIS_CLASS,
        },
      ),
    );
    svgAppend(layer, EvolutionGrid.#arrowHead(right + 10, bottom, "right"));
    svgAppend(
      layer,
      EvolutionGrid.#text("Evolution", right + 6, bottom + 38, {
        "text-anchor": "end",
        "font-size": FONT.axis,
        fill: COLORS.axisText,
        "font-style": "italic",
      }),
    );

    svgAppend(
      layer,
      EvolutionGrid.#line(
        { x1: left, y1: bottom, x2: left, y2: top - 10 },
        { stroke: COLORS.axis, class: AXIS_CLASS },
      ),
    );
    svgAppend(layer, EvolutionGrid.#arrowHead(left, top - 10, "up"));
    const yLabel = EvolutionGrid.#text(this.yAxisLabel, 0, 0, {
      "text-anchor": "middle",
      "font-size": FONT.axis,
      fill: COLORS.axisText,
      "font-style": "italic",
    });
    svgAttr(yLabel, { transform: `translate(${left - 46}, ${(top + bottom) / 2}) rotate(-90)` });
    svgAppend(layer, yLabel);

    // Axis end labels [bottom, top] — configurable via `y-axis Label->Bottom->Top`.
    svgAppend(
      layer,
      EvolutionGrid.#text(this.yAxisEndLabels[1], left - 10, top + 11, {
        "text-anchor": "end",
        "font-size": FONT.stage,
        fill: COLORS.axisText,
      }),
    );
    svgAppend(
      layer,
      EvolutionGrid.#text(this.yAxisEndLabels[0], left - 10, bottom - 2, {
        "text-anchor": "end",
        "font-size": FONT.stage,
        fill: COLORS.axisText,
      }),
    );
  }

  static #clamp01(n: number): number {
    return n < 0 ? 0 : n > 1 ? 1 : n;
  }

  static #rect(box: Box, attrs: Attrs): SVGElement {
    return svgAttr(svgCreate("rect"), { ...box, "stroke-width": 1, ...attrs });
  }

  static #line(ends: LineEnds, attrs: Attrs): SVGElement {
    return svgAttr(svgCreate("line"), { ...ends, "stroke-width": 1, ...attrs });
  }

  static #text(content: string, x: number, y: number, attrs: Attrs): SVGElement {
    const el = svgAttr(svgCreate("text"), {
      x,
      y,
      "font-family": FONT.family,
      class: AXIS_TEXT_CLASS,
      ...attrs,
    });
    el.textContent = content;
    return el;
  }

  static #arrowHead(x: number, y: number, dir: "right" | "up"): SVGElement {
    const s = 5;
    const points =
      dir === "right"
        ? `${x - s},${y - s} ${x + 2},${y} ${x - s},${y + s}`
        : `${x - s},${y + s} ${x},${y - 2} ${x + s},${y + s}`;
    return svgAttr(svgCreate("polygon"), { points, fill: COLORS.axis, class: AXIS_CLASS });
  }
}

type Attrs = Record<string, string | number>;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface PlotEdges {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

interface LineEnds {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}
