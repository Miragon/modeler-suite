// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import MapResizeHandles from "../src/map-resize/MapResizeHandles.js";

const START = { width: 1080, height: 680 };

describe("sizeForDrag", () => {
  it("moves only the dragged edge", () => {
    expect(MapResizeHandles.sizeForDrag(START, "x", { dx: 203, dy: 57 })).toEqual({
      width: 1280,
      height: 680,
    });
    expect(MapResizeHandles.sizeForDrag(START, "y", { dx: 203, dy: 57 })).toEqual({
      width: 1080,
      height: 740,
    });
  });

  it("snaps to 10px steps", () => {
    expect(MapResizeHandles.sizeForDrag(START, "xy", { dx: 123, dy: -44 })).toEqual({
      width: 1200,
      height: 640,
    });
  });

  it("snaps magnetically to a preset within 12px", () => {
    expect(MapResizeHandles.sizeForDrag(START, "xy", { dx: 355, dy: 211 })).toEqual({
      width: 1440,
      height: 900,
    });
    expect(MapResizeHandles.sizeForDrag(START, "xy", { dx: 691, dy: 47 })).toEqual({
      width: 1760,
      height: 720,
    });
  });

  it("keeps the start aspect ratio with Shift", () => {
    const size = MapResizeHandles.sizeForDrag(
      START,
      "xy",
      { dx: 540, dy: 3 },
      {
        keepAspectRatio: true,
        disableSnapping: false,
      },
    );
    expect(size).toEqual({ width: 1620, height: 1020 });
    const fromEdge = MapResizeHandles.sizeForDrag(
      START,
      "y",
      { dx: 0, dy: 340 },
      {
        keepAspectRatio: true,
        disableSnapping: false,
      },
    );
    expect(fromEdge).toEqual({ width: 1620, height: 1020 });
  });

  it("gives whole pixels without snapping when Alt is held", () => {
    expect(
      MapResizeHandles.sizeForDrag(
        START,
        "xy",
        { dx: 3.4, dy: 7.6 },
        {
          keepAspectRatio: false,
          disableSnapping: true,
        },
      ),
    ).toEqual({ width: 1083, height: 688 });
  });

  it("clamps to the minimum and the maximum", () => {
    expect(MapResizeHandles.sizeForDrag(START, "xy", { dx: -5000, dy: -5000 })).toEqual({
      width: 480,
      height: 320,
    });
    expect(MapResizeHandles.sizeForDrag(START, "xy", { dx: 99999, dy: 99999 })).toEqual({
      width: 5000,
      height: 5000,
    });
  });
});

describe("sizeLabel", () => {
  it("names a preset size", () => {
    expect(MapResizeHandles.sizeLabel({ width: 1440, height: 900 })).toBe("1440 × 900 · Large");
  });

  it("shows only the numbers for a custom size", () => {
    expect(MapResizeHandles.sizeLabel({ width: 1234, height: 777 })).toBe("1234 × 777");
  });
});
