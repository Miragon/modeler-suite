import type Canvas from "diagram-js/lib/core/Canvas.js";

/** The visible part of the canvas in diagram coordinates: the contract's view state. */
export interface ViewState {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The contract's `getViewState` and `setViewState` on a diagram-js canvas. An untyped host may
 * send anything, so a state that is no box of finite numbers with a size is ignored.
 */
export class ViewboxState {
  readonly #canvas: Pick<Canvas, "viewbox">;

  constructor(canvas: Pick<Canvas, "viewbox">) {
    this.#canvas = canvas;
  }

  /** The box the canvas shows, or `undefined` while it has none (no size yet, torn down). */
  read(): ViewState | undefined {
    try {
      const { x, y, width, height } = this.#canvas.viewbox();
      const state = { x, y, width, height };
      return ViewboxState.isViewState(state) ? state : undefined;
    } catch {
      return undefined;
    }
  }

  /** Shows `state`, when it is one. */
  write(state: unknown): void {
    if (!ViewboxState.isViewState(state)) return;
    this.#canvas.viewbox({ x: state.x, y: state.y, width: state.width, height: state.height });
  }

  private static isViewState(state: unknown): state is ViewState {
    if (typeof state !== "object" || state === null) return false;
    const { x, y, width, height } = state as Record<string, unknown>;
    return (
      ViewboxState.#isFiniteNumber(x) &&
      ViewboxState.#isFiniteNumber(y) &&
      ViewboxState.#isFiniteNumber(width) &&
      ViewboxState.#isFiniteNumber(height) &&
      width > 0 &&
      height > 0
    );
  }

  static #isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
  }
}
