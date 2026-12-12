import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PictureRefresh } from "../src/core/index.js";

describe("PictureRefresh", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup(render = vi.fn(async () => new Blob(["png"]))) {
    const uploaded: Blob[] = [];
    const preview = new PictureRefresh({
      render,
      pictures: { upload: async (png) => void uploaded.push(png), download: async () => undefined },
      delayMs: 1000,
    });
    return { preview, render, uploaded };
  }

  it("renders and uploads one picture once the saves have settled", async () => {
    const { preview, render, uploaded } = setup();
    preview.saved();
    await vi.advanceTimersByTimeAsync(500);
    preview.saved();
    await vi.advanceTimersByTimeAsync(999);
    expect(uploaded).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(render).toHaveBeenCalledOnce();
    expect(uploaded).toHaveLength(1);
  });

  it("uploads nothing when the picture cannot be rendered, and tries again after the next save", async () => {
    const render = vi.fn<() => Promise<Blob>>().mockRejectedValueOnce(new Error("no font"));
    render.mockResolvedValue(new Blob(["png"]));
    const { preview, uploaded } = setup(render);
    preview.saved();
    await vi.advanceTimersByTimeAsync(1000);
    expect(uploaded).toHaveLength(0);
    preview.saved();
    await vi.advanceTimersByTimeAsync(1000);
    expect(uploaded).toHaveLength(1);
  });

  it("uploads nothing after it is disposed", async () => {
    const { preview, uploaded } = setup();
    preview.saved();
    preview.dispose();
    await vi.advanceTimersByTimeAsync(1000);
    expect(uploaded).toHaveLength(0);
  });
});
