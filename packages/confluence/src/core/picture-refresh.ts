import type { ModelVersion } from "./model-version.js";
import type { ModelPictures } from "./ports.js";

export interface PictureRefreshOptions {
  render(): Promise<Blob>;
  pictures: ModelPictures;
  /** Quiet time after the last save before the picture is rendered, default 10 s. */
  delayMs?: number | undefined;
  /** Time after opening before a missing or outdated picture is rendered, default 2 s. */
  openDelayMs?: number | undefined;
}

/**
 * Keeps a model's picture in step with its versions: once a frame's saves have settled, as a
 * picture per save would upload an attachment version for every edit; and once a frame opens a
 * model whose picture is missing or shows an older version (a model created from the space page,
 * a version an agent saved). A failed render or upload only logs, as the picture is for page
 * exports and never holds up the canvas.
 */
export class PictureRefresh {
  readonly #options: PictureRefreshOptions;
  readonly #delayMs: number;
  readonly #openDelayMs: number;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #version: ModelVersion | undefined;
  #disposed = false;

  constructor(options: PictureRefreshOptions) {
    this.#options = options;
    this.#delayMs = options.delayMs ?? 10_000;
    this.#openDelayMs = options.openDelayMs ?? 2_000;
  }

  /** A version was saved: the picture follows once no save came for the quiet time. */
  saved(version: ModelVersion): void {
    this.#schedule(version, this.#delayMs);
  }

  /** The canvas shows `version`: the picture follows if it is missing or shows an older one. */
  async opened(version: ModelVersion): Promise<void> {
    try {
      const shown = await this.#options.pictures.shownVersion();
      if (!shown || version.isNewerThan(shown)) this.#schedule(version, this.#openDelayMs);
    } catch (error) {
      console.warn("modeler-confluence: the model's picture could not be checked", error);
    }
  }

  dispose(): void {
    this.#disposed = true;
    clearTimeout(this.#timer);
  }

  #schedule(version: ModelVersion, delayMs: number): void {
    if (this.#disposed) return;
    clearTimeout(this.#timer);
    this.#version = version;
    this.#timer = setTimeout(() => void this.#refresh(), delayMs);
  }

  async #refresh(): Promise<void> {
    const version = this.#version;
    if (!version) return;
    try {
      const png = await this.#options.render();
      if (!this.#disposed) await this.#options.pictures.upload(png, version);
    } catch (error) {
      console.warn("modeler-confluence: the model's picture was not updated", error);
    }
  }
}
