import { describe, expect, it } from "vitest";

import { watermarkPlace, zoomRowRaised, type WatermarkObstacle } from "./bottom-row.js";

describe("zoomRowRaised (web bottom row)", () => {
  const ZOOM = 173;
  const LEGAL_RIGHT = 300;

  it("keeps the zoom panel in the bottom row while 8px stay to the legal line", () => {
    expect(zoomRowRaised({ containerWidth: 1280, legalRight: LEGAL_RIGHT, zoomWidth: ZOOM })).toBe(
      false,
    );
    // zoom left = 493 − 12 − 173 = 308 = 300 + 8
    expect(zoomRowRaised({ containerWidth: 493, legalRight: LEGAL_RIGHT, zoomWidth: ZOOM })).toBe(
      false,
    );
  });

  it("raises it once less than 8px would stay", () => {
    expect(zoomRowRaised({ containerWidth: 492, legalRight: LEGAL_RIGHT, zoomWidth: ZOOM })).toBe(
      true,
    );
    expect(zoomRowRaised({ containerWidth: 360, legalRight: LEGAL_RIGHT, zoomWidth: ZOOM })).toBe(
      true,
    );
  });

  it("follows the measured widths, not fixed ones", () => {
    expect(zoomRowRaised({ containerWidth: 493, legalRight: 301, zoomWidth: ZOOM })).toBe(true);
    expect(zoomRowRaised({ containerWidth: 493, legalRight: LEGAL_RIGHT, zoomWidth: 174 })).toBe(
      true,
    );
    expect(zoomRowRaised({ containerWidth: 493, legalRight: LEGAL_RIGHT, zoomWidth: 172 })).toBe(
      false,
    );
  });

  it("is false while either of the two is not shown", () => {
    expect(zoomRowRaised({ containerWidth: 360, zoomWidth: ZOOM })).toBe(false);
    expect(zoomRowRaised({ containerWidth: 360, legalRight: LEGAL_RIGHT })).toBe(false);
    expect(
      zoomRowRaised({ containerWidth: 360, legalRight: undefined, zoomWidth: undefined }),
    ).toBe(false);
  });
});

describe("watermarkPlace", () => {
  const mark = { markWidth: 160, markHeight: 24 };
  const box = (left: number, right: number, bottom: number, top: number): WatermarkObstacle => ({
    left,
    right,
    bottom,
    top,
  });

  it("stands in the middle of the bottom row where nothing is near", () => {
    const zoom = box(1095, 1268, 12, 52);
    expect(watermarkPlace({ containerWidth: 1280, ...mark, obstacles: [zoom] })).toEqual({
      centerX: 640,
      bottom: 12,
    });
  });

  it("stands left of the zoom panel, level with it, where the middle is taken", () => {
    const zoom = box(215, 388, 60, 100);
    const legal = box(12, 388, 12, 52);
    expect(watermarkPlace({ containerWidth: 400, ...mark, obstacles: [zoom, legal] })).toEqual({
      centerX: 127,
      bottom: 68,
    });
  });

  it("stands right of the part when the left has no room", () => {
    const pill = box(12, 560, 12, 52);
    const place = watermarkPlace({ containerWidth: 1000, ...mark, obstacles: [pill] });
    expect(place).toEqual({ centerX: 648, bottom: 20 });
  });

  it("rises above the stack when no side has room", () => {
    const stack = box(12, 388, 12, 52);
    expect(watermarkPlace({ containerWidth: 400, ...mark, obstacles: [stack] })).toEqual({
      centerX: 200,
      bottom: 60,
    });
  });
});
