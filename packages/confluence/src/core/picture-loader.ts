import type { ModelId } from "./model-id.js";
import type { ModelPicture } from "./model-picture.js";
import type { ModelVersion } from "./model-version.js";
import type { ModelPictures } from "./ports.js";

export interface PictureLoaderOptions {
  picturesOf(model: ModelId): ModelPictures;
  /** How many pictures download at once, default 3. */
  concurrency?: number | undefined;
}

/**
 * Downloads models' pictures for a list of them, a few at a time, as a space with a hundred models
 * would otherwise send hundreds of requests at once and hit Confluence's rate limit.
 */
export class PictureLoader {
  readonly #options: PictureLoaderOptions;
  readonly #concurrency: number;
  readonly #waiting: (() => void)[] = [];
  readonly #pictures = new Map<string, Promise<ModelPicture | undefined>>();
  #running = 0;

  constructor(options: PictureLoaderOptions) {
    this.#options = options;
    this.#concurrency = options.concurrency ?? 3;
    if (!Number.isInteger(this.#concurrency) || this.#concurrency < 1) {
      throw new Error(`Not a number of downloads at a time: ${this.#concurrency}`);
    }
  }

  /**
   * The picture of `model` at `version`, or nothing while it has none; downloaded once. A failed
   * download is forgotten, so the next ask tries again once Confluence's rate limit has passed.
   */
  load(model: ModelId, version: ModelVersion): Promise<ModelPicture | undefined> {
    const key = `${model}@${version}`;
    let picture = this.#pictures.get(key);
    if (!picture) {
      picture = this.#inTurn(() => this.#options.picturesOf(model).download());
      picture.catch(() => this.#pictures.delete(key));
      this.#pictures.set(key, picture);
    }
    return picture;
  }

  async #inTurn<T>(task: () => Promise<T>): Promise<T> {
    if (this.#running < this.#concurrency) this.#running += 1;
    else await new Promise<void>((takeSlot) => this.#waiting.push(takeSlot));
    try {
      return await task();
    } finally {
      const next = this.#waiting.shift();
      if (next) next();
      else this.#running -= 1;
    }
  }
}
