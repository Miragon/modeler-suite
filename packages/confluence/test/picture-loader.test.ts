import { describe, expect, it } from "vitest";
import {
  ModelId,
  ModelPicture,
  ModelVersion,
  PictureLoader,
  type ModelPictures,
} from "../src/core/index.js";

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, ...Array<number>(20).fill(0)]);

/** Every model's picture as a download that waits until the test finishes or fails it. */
function pendingDownloads() {
  const started: { model: string; finish(): void; fail(): void }[] = [];
  const picturesOf = (model: ModelId): ModelPictures => ({
    upload: async () => undefined,
    shownVersion: async () => undefined,
    download: () =>
      new Promise<ModelPicture | undefined>((resolve, reject) => {
        started.push({
          model: model.value,
          finish: () => resolve(ModelPicture.fromPng(png)),
          fail: () => reject(new Error("HTTP 429")),
        });
      }),
  });
  return { started, picturesOf };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("PictureLoader", () => {
  it("downloads only a few pictures at a time and starts the next once one has finished", async () => {
    const { started, picturesOf } = pendingDownloads();
    const loader = new PictureLoader({ picturesOf, concurrency: 2 });
    for (const id of ["a", "b", "c", "d"]) void loader.load(ModelId.of(id), ModelVersion.of(1));
    await settle();
    expect(started.map(({ model }) => model)).toEqual(["a", "b"]);
    started[0]!.finish();
    await settle();
    expect(started.map(({ model }) => model)).toEqual(["a", "b", "c"]);
  });

  it("downloads a model's picture once per version, as a search shows the same models again", async () => {
    const { started, picturesOf } = pendingDownloads();
    const loader = new PictureLoader({ picturesOf });
    const first = loader.load(ModelId.of("a"), ModelVersion.of(1));
    const again = loader.load(ModelId.of("a"), ModelVersion.of(1));
    await settle();
    started[0]!.finish();
    expect(await again).toBe(await first);
    void loader.load(ModelId.of("a"), ModelVersion.of(2));
    await settle();
    expect(started.map(({ model }) => model)).toEqual(["a", "a"]);
  });

  it("rejects a picture that fails to download, goes on with the next and tries it again when asked", async () => {
    const { started, picturesOf } = pendingDownloads();
    const loader = new PictureLoader({ picturesOf, concurrency: 1 });
    const failing = loader.load(ModelId.of("a"), ModelVersion.of(1));
    const next = loader.load(ModelId.of("b"), ModelVersion.of(1));
    await settle();
    started[0]!.fail();
    await expect(failing).rejects.toThrow("HTTP 429");
    await settle();
    started[1]!.finish();
    expect(await next).toBeInstanceOf(ModelPicture);
    void loader.load(ModelId.of("a"), ModelVersion.of(1));
    await settle();
    expect(started.map(({ model }) => model)).toEqual(["a", "b", "a"]);
  });

  it("keeps to the limit when a picture is asked for just as a download finishes", async () => {
    const { started, picturesOf } = pendingDownloads();
    const loader = new PictureLoader({ picturesOf, concurrency: 1 });
    void loader.load(ModelId.of("a"), ModelVersion.of(1));
    void loader.load(ModelId.of("b"), ModelVersion.of(1));
    await settle();
    started[0]!.finish();
    await Promise.resolve();
    void loader.load(ModelId.of("c"), ModelVersion.of(1));
    await settle();
    expect(started.map(({ model }) => model)).toEqual(["a", "b"]);
  });

  it("refuses a limit below one download at a time, which would never download anything", () => {
    const { picturesOf } = pendingDownloads();
    expect(() => new PictureLoader({ picturesOf, concurrency: 0 })).toThrow();
  });
});
