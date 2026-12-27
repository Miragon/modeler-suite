import { describe, expect, it } from "vitest";

import type { CanvasFacts } from "./webview.js";
import { CanvasSnapshot } from "./canvas-facts.js";

const canvas: CanvasFacts = {
  shapes: 3,
  connections: 1,
  positions: ["-40,12", "100,0", "100,20"],
};

describe("CanvasSnapshot.same", () => {
  it("needs the same shapes, connections and positions", () => {
    expect(CanvasSnapshot.of(canvas).same({ ...canvas })).toBe(true);
    expect(CanvasSnapshot.of(canvas).same({ ...canvas, connections: 2 })).toBe(false);
    expect(
      CanvasSnapshot.of(canvas).same({ ...canvas, positions: ["-40,12", "100,0", "101,20"] }),
    ).toBe(false);
  });
});

describe("CanvasSnapshot.similar", () => {
  it("takes every shape up to two pixels off, whichever order the positions sort in", () => {
    expect(
      CanvasSnapshot.of(canvas).similar({ ...canvas, positions: ["-42,14", "98,2", "102,18"] }),
    ).toBe(true);
    expect(
      CanvasSnapshot.of(canvas).similar({ ...canvas, positions: ["102,18", "-42,14", "98,2"] }),
    ).toBe(true);
  });

  it("pairs shapes by distance, not by the order their positions sort in", () => {
    const columns: CanvasFacts = { shapes: 2, connections: 0, positions: ["100,50", "101,10"] };
    expect(
      CanvasSnapshot.of(columns).similar({ ...columns, positions: ["101,50", "100,10"] }),
    ).toBe(true);

    const apart: CanvasFacts = { shapes: 2, connections: 0, positions: ["100,0", "101,500"] };
    expect(CanvasSnapshot.of(apart).similar({ ...apart, positions: ["101,0", "100,500"] })).toBe(
      true,
    );
  });

  it("gives every shape one partner, also where two shapes both fit one", () => {
    const close: CanvasFacts = { shapes: 2, connections: 0, positions: ["0,0", "2,0"] };

    expect(CanvasSnapshot.of(close).similar({ ...close, positions: ["2,0", "-2,0"] })).toBe(true);
    expect(CanvasSnapshot.of(close).similar({ ...close, positions: ["2,0", "10,0"] })).toBe(false);
  });

  it("fails a shape three pixels off, another count and another number of positions", () => {
    expect(
      CanvasSnapshot.of(canvas).similar({ ...canvas, positions: ["-40,12", "100,0", "100,23"] }),
    ).toBe(false);
    expect(CanvasSnapshot.of(canvas).similar({ ...canvas, shapes: 4 })).toBe(false);
    expect(CanvasSnapshot.of(canvas).similar({ ...canvas, connections: 0 })).toBe(false);
    expect(CanvasSnapshot.of(canvas).similar({ ...canvas, positions: ["-40,12", "100,0"] })).toBe(
      false,
    );
  });
});

describe("CanvasSnapshot.showsEdit", () => {
  it("takes the edit within the tolerance where it added or moved a shape further", () => {
    const edited: CanvasFacts = { ...canvas, positions: ["-40,12", "100,0", "100,80"] };
    const shows = CanvasSnapshot.showsEdit(canvas, edited);

    expect(shows({ ...canvas, positions: ["-41,12", "100,1", "101,79"] })).toBe(true);
    expect(shows(canvas)).toBe(false);
  });

  it("asks for the edit's exact positions where the edit moved no shape beyond the tolerance", () => {
    const nudged: CanvasFacts = { ...canvas, positions: ["-40,12", "100,0", "101,20"] };
    const shows = CanvasSnapshot.showsEdit(canvas, nudged);

    expect(shows(nudged)).toBe(true);
    expect(shows(canvas)).toBe(false);
  });
});

describe("CanvasSnapshot.describe", () => {
  it("counts shapes and connections", () => {
    expect(CanvasSnapshot.of(canvas).describe()).toBe("3 shapes and 1 connections");
  });
});
