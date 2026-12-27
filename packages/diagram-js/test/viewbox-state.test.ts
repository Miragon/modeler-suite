import { describe, expect, it } from "vitest";
import { ViewboxState } from "../src/index.js";

function canvasShowing(box: { x: number; y: number; width: number; height: number }) {
  let shown = box;
  return {
    viewbox(next?: typeof box) {
      if (next) shown = next;
      return { ...shown, scale: 2, inner: shown, outer: { width: 800, height: 600 } };
    },
  };
}

describe("ViewboxState", () => {
  it("reads the shown box and writes only a box of finite numbers with a size", () => {
    const canvas = canvasShowing({ x: 1, y: 2, width: 3, height: 4 });
    const state = new ViewboxState(canvas as never);
    expect(state.read()).toEqual({ x: 1, y: 2, width: 3, height: 4 });
    state.write({ x: 0, y: 0, width: 0, height: 10 });
    state.write({ x: Number.NaN, y: 0, width: 5, height: 10 });
    state.write("nothing");
    expect(state.read()).toEqual({ x: 1, y: 2, width: 3, height: 4 });
    state.write({ x: 5, y: 6, width: 7, height: 8 });
    expect(state.read()).toEqual({ x: 5, y: 6, width: 7, height: 8 });
  });

  it("reads nothing from a canvas that has no box", () => {
    const state = new ViewboxState({
      viewbox: () => {
        throw new Error("no size");
      },
    } as never);
    expect(state.read()).toBeUndefined();
  });
});
