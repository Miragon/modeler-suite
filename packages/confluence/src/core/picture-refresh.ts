import type { ModelPictures } from "./ports.js";

export interface PictureRefreshOptions {
  render(): Promise<Blob>;
  pictures: ModelPictures;
  /** Quiet time after the last save before the picture is rendered, default 10 s. */
  delayMs?: number | undefined;
}

/**
 * Keeps a model's picture in step with its saves, once they have settled: a picture per save would
 * upload an attachment version for every edit. A failed render or upload only logs, as the picture
 * is for page exports and never holds up the canvas.
 */
export class PictureRefresh {
  readonly #options: PictureRefreshOptions;
  readonly #delayMs: number;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #disposed = false;

  constructor(options: PictureRefreshOptions) {
    this.#options = options;
    this.#delayMs = options.delayMs ?? 10_000;
  }

  /** A version was saved: the picture follows once no save came for the quiet time. */
  saved(): void {
    if (this.#disposed) return;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.#refresh(), this.#delayMs);
  }

  dispose(): void {
    this.#disposed = true;
    clearTimeout(this.#timer);
  }

  async #refresh(): Promise<void> {
    try {
      const png = await this.#options.render();
      if (!this.#disposed) await this.#options.pictures.upload(png);
    } catch (error) {
      console.warn("modeler-confluence: the model's picture was not updated", error);
    }
  }
}
