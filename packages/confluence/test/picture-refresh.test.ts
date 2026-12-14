import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModelVersion, PictureRefresh } from "../src/core/index.js";

describe("PictureRefresh", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup(
    render = vi.fn(async () => new Blob(["png"])),
    shown: ModelVersion | undefined = undefined,
  ) {
    const uploaded: { png: Blob; version: number }[] = [];
    const preview = new PictureRefresh({
      render,
      pictures: {
        upload: async (png, version) => void uploaded.push({ png, version: version.number }),
        shownVersion: async () => shown,
        download: async () => undefined,
      },
      delayMs: 1000,
      openDelayMs: 200,
    });
    return { preview, render, uploaded };
  }

  it("renders and uploads one picture of the last saved version once the saves have settled", async () => {
    const { preview, render, uploaded } = setup();
    preview.saved(ModelVersion.of(2));
    await vi.advanceTimersByTimeAsync(500);
    preview.saved(ModelVersion.of(3));
    await vi.advanceTimersByTimeAsync(999);
    expect(uploaded).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(render).toHaveBeenCalledOnce();
    expect(uploaded.map(({ version }) => version)).toEqual([3]);
  });

  it("uploads nothing when the picture cannot be rendered, and tries again after the next save", async () => {
    const render = vi.fn<() => Promise<Blob>>().mockRejectedValueOnce(new Error("no font"));
    render.mockResolvedValue(new Blob(["png"]));
    const { preview, uploaded } = setup(render);
    preview.saved(ModelVersion.of(2));
    await vi.advanceTimersByTimeAsync(1000);
    expect(uploaded).toHaveLength(0);
    preview.saved(ModelVersion.of(3));
    await vi.advanceTimersByTimeAsync(1000);
    expect(uploaded).toHaveLength(1);
  });

  it("uploads nothing after it is disposed", async () => {
    const { preview, uploaded } = setup();
    preview.saved(ModelVersion.of(2));
    preview.dispose();
    await vi.advanceTimersByTimeAsync(1000);
    expect(uploaded).toHaveLength(0);
  });

  it("renders a model opened without a picture, as one created from the space page", async () => {
    const { preview, uploaded } = setup();
    await preview.opened(ModelVersion.of(1));
    await vi.advanceTimersByTimeAsync(200);
    expect(uploaded.map(({ version }) => version)).toEqual([1]);
  });

  it("renders a model opened with a picture of an older version, as after an agent's save", async () => {
    const { preview, uploaded } = setup(undefined, ModelVersion.of(2));
    await preview.opened(ModelVersion.of(3));
    await vi.advanceTimersByTimeAsync(200);
    expect(uploaded.map(({ version }) => version)).toEqual([3]);
  });

  it("renders nothing for a model whose picture shows the version on the canvas", async () => {
    const { preview, render } = setup(undefined, ModelVersion.of(3));
    await preview.opened(ModelVersion.of(3));
    await vi.advanceTimersByTimeAsync(1000);
    expect(render).not.toHaveBeenCalled();
  });
});
