import { describe, expect, it, vi } from "vitest";
import { CanvasFreeArea } from "../src/index.js";

function canvasShowing(box: { x: number; y: number; width: number; height: number }) {
  let shown = box;
  return {
    viewbox(next?: typeof box) {
      if (next) shown = next;
      return { ...shown, scale: 2, inner: shown, outer: { width: 800, height: 600 } };
    },
  };
}

describe("CanvasFreeArea", () => {
  const canvas = canvasShowing({ x: 100, y: 50, width: 400, height: 300 });

  it("centres in the whole canvas or the margins the renderer's palette needs", () => {
    expect(new CanvasFreeArea(undefined).centre(canvas as never)).toEqual({ x: 300, y: 200 });
    const own = { top: 100, right: 0, bottom: 0, left: 0 };
    expect(new CanvasFreeArea(undefined, own).centre(canvas as never)).toEqual({ x: 300, y: 225 });
  });

  it("takes the host's insets or its centre", () => {
    const insets = vi.fn(() => ({ top: 0, right: 200, bottom: 0, left: 0 }));
    expect(new CanvasFreeArea({ insets }).centre(canvas as never)).toEqual({ x: 250, y: 200 });
    expect(new CanvasFreeArea({ center: () => ({ x: 7, y: 9 }) }).centre(canvas as never)).toEqual({
      x: 7,
      y: 9,
    });
  });
});
