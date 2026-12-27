/**
 * A 2D canvas context made on first use, for measuring text and reading colours. Outside a real
 * browser there is none: jsdom has no canvas and logs an error for every getContext call.
 */
export class LazyCanvasContext {
  #context: CanvasRenderingContext2D | null | undefined;

  constructor(
    private readonly settings: CanvasRenderingContext2DSettings = {},
    private readonly size?: { readonly width: number; readonly height: number },
  ) {}

  get(): CanvasRenderingContext2D | null {
    this.#context ??=
      typeof document !== "undefined" && typeof CanvasRenderingContext2D !== "undefined"
        ? Object.assign(document.createElement("canvas"), this.size ?? {}).getContext(
            "2d",
            this.settings,
          )
        : null;
    return this.#context;
  }
}
