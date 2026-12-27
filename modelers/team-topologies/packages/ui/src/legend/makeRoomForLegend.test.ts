import { afterEach, describe, expect, it, vi } from "vitest";
import { makeRoomForLegend } from "./makeRoomForLegend";

function fakeSelection() {
  const select = vi.fn();
  return { selection: { select }, select };
}

describe("makeRoomForLegend", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("closes the inspector sheet on narrow screens", () => {
    const matchMedia = vi.fn(() => ({ matches: true }));
    vi.stubGlobal("matchMedia", matchMedia);
    const { selection, select } = fakeSelection();

    makeRoomForLegend(selection);

    expect(matchMedia).toHaveBeenCalledWith("(max-width: 760px)");
    expect(select).toHaveBeenCalledWith(null);
  });

  it("keeps the selection where the side panel and the legend fit side by side", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const { selection, select } = fakeSelection();

    makeRoomForLegend(selection);

    expect(select).not.toHaveBeenCalled();
  });
});
