// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import type Canvas from "diagram-js/lib/core/Canvas";
import EvolutionGrid, { DEFAULT_Y_AXIS_END_LABELS } from "../src/draw/EvolutionGrid.js";

/** Pure math tests (P7): no canvas/rendering needed. */
function grid(): EvolutionGrid {
  return new EvolutionGrid(undefined as unknown as Canvas);
}

describe("EvolutionGrid (single source of math)", () => {
  it("toCanvas: evolution -> x, visibility -> y (top = visible)", () => {
    const g = grid();
    const p0 = g.toCanvas({ visibility: 1, evolution: 0 });
    const p1 = g.toCanvas({ visibility: 0, evolution: 1 });
    expect(p1.x).toBeGreaterThan(p0.x); // evolution grows to the right
    expect(p1.y).toBeGreaterThan(p0.y); // visibility 0 is further down
  });

  it("invariant: toCanvas(fromCanvas(p)) ~= p (within the plot area)", () => {
    const g = grid();
    for (const coord of [
      { visibility: 0.43, evolution: 0.35 },
      { visibility: 0.95, evolution: 0.63 },
      { visibility: 0.1, evolution: 0.71 },
    ]) {
      const back = g.fromCanvas(g.toCanvas(coord));
      expect(back.evolution).toBeCloseTo(coord.evolution, 6);
      expect(back.visibility).toBeCloseTo(coord.visibility, 6);
    }
  });

  it("fromCanvas clamps to [0,1]", () => {
    const g = grid();
    const c = g.fromCanvas({ x: -9999, y: 9999 });
    expect(c.evolution).toBe(0);
    expect(c.visibility).toBe(0);
  });

  it("stageOf follows the (configurable) boundaries", () => {
    const g = grid();
    expect(g.stageOf(0.05)).toBe(0);
    expect(g.stageOf(0.5)).toBe(2);
    expect(g.stageOf(0.95)).toBe(3);
    g.configure({ title: "T", stageBoundaries: [0.6, 0.7, 0.8] });
    expect(g.stageOf(0.5)).toBe(0);
  });

  it("respects config.size in toCanvas/outerBounds (export viewBox)", () => {
    const g = grid();
    g.configure({ title: "T", size: { width: 1760, height: 720 } });
    expect(g.getPlotSize()).toEqual({ width: 1760, height: 720 });
    expect(g.outerBounds().width).toBeGreaterThan(1760);
  });
});

describe("EvolutionGrid.render (axis background)", () => {
  function renderAxes(configure?: (grid: EvolutionGrid) => void): SVGGElement {
    const layer = document.createElementNS("http://www.w3.org/2000/svg", "g");
    const canvas = { getLayer: () => layer } as unknown as Canvas;
    const g = new EvolutionGrid(canvas);
    configure?.(g);
    g.render();
    return layer;
  }

  const texts = (layer: SVGGElement) =>
    Array.from(layer.querySelectorAll("text")).map((node) => node.textContent);

  it("defaults the value-chain end labels to title case like the axis titles", () => {
    expect(DEFAULT_Y_AXIS_END_LABELS).toEqual(["Invisible", "Visible"]);
    expect(texts(renderAxes())).toEqual(expect.arrayContaining(["Invisible", "Visible"]));
    const configured = renderAxes((g) => g.configure({ title: "T" }));
    expect(texts(configured)).toEqual(expect.arrayContaining(["Invisible", "Visible"]));
  });

  it("keeps custom end labels from `y-axis Label->Bottom->Top`", () => {
    const layer = renderAxes((g) =>
      g.configure({ title: "T", yAxisEndLabels: ["Hidden", "Shown"] }),
    );
    expect(texts(layer)).toEqual(expect.arrayContaining(["Hidden", "Shown"]));
    expect(texts(layer)).not.toContain("Visible");
  });

  it("marks axis lines and texts with the classes the export keeps", () => {
    const layer = renderAxes();
    expect(layer.querySelectorAll(".wardley-axis")).toHaveLength(4);
    const axisTexts = layer.querySelectorAll("text.wardley-axis-text");
    expect(axisTexts.length).toBe(layer.querySelectorAll("text").length);
  });
});

describe("EvolutionGrid.configure size limits", () => {
  it("falls back to the default plot for non-finite sizes", () => {
    const g = grid();
    g.configure({ title: "T", size: { width: Number.NaN, height: Number.POSITIVE_INFINITY } });
    expect(g.getPlotSize()).toEqual({ width: 1080, height: 680 });
  });

  it("clamps to PLOT_MIN and PLOT_MAX", () => {
    const g = grid();
    g.configure({ title: "T", size: { width: -100, height: 9000 } });
    expect(g.getPlotSize()).toEqual({ width: 480, height: 5000 });
  });

  it("keeps an in-range size as written", () => {
    const g = grid();
    g.configure({ title: "T", size: { width: 1234.5, height: 777 } });
    expect(g.getPlotSize()).toEqual({ width: 1234.5, height: 777 });
  });
});
