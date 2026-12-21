/**
 * The board as the shell's zoom target: what the zoom panel and the four chrome keys act on.
 * It is written on the board's public calls alone (the view state and the content's box), so
 * the board takes each step as a view its host set, and its arm rules decide what that means
 * for a model that is being edited.
 */
import {
  canZoomIn,
  canZoomOut,
  fitViewbox,
  freeRectCenter,
  ZOOM_MAX,
  ZOOM_MIN,
  type Bounds,
  type Insets,
  type Size,
  type ZoomTarget,
} from "@miragon/modeler-shell/core";

/**
 * How much of a node's box a kept view has to show, in px each way: enough to see that the
 * board is not empty and where the rest of it lies.
 */
export const IN_SIGHT_PX = 48;

/** A board's view state: where its origin stands in the box, in px, and the scale. */
export class BoardView {
  private constructor(
    readonly x: number,
    readonly y: number,
    readonly zoom: number,
  ) {}

  /** Throws for a coordinate that is not a finite number and for a zoom that is not above 0. */
  static of(numbers: { readonly x: number; readonly y: number; readonly zoom: number }) {
    const view = BoardView.parse(numbers);
    if (!view) throw new Error(`not a board view: ${JSON.stringify(numbers)}`);
    return view;
  }

  /** What a board or a host hands back as a view: undefined for anything else. */
  static parse(value: unknown): BoardView | undefined {
    if (value === null || typeof value !== "object") return undefined;
    const { x, y, zoom } = value as Record<string, unknown>;
    if (
      !BoardView.#isNumber(x) ||
      !BoardView.#isNumber(y) ||
      !BoardView.#isNumber(zoom) ||
      zoom <= 0
    )
      return undefined;
    return new BoardView(x, y, zoom);
  }

  /** A board's view state as numbers; a board without one stands at its origin, at 100 %. */
  static ofBoard(board: Pick<ViewedBoard, "getViewState">): BoardView {
    return BoardView.parse(board.getViewState()) ?? BoardView.of({ x: 0, y: 0, zoom: 1 });
  }

  static #isNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
  }

  equals(other: BoardView): boolean {
    return this.x === other.x && this.y === other.y && this.zoom === other.zoom;
  }

  /** The same zoom around the middle of the box: what is there stays there. */
  zoomedAbout(zoom: number, size: Size): BoardView {
    const centre = { x: size.width / 2, y: size.height / 2 };
    const factor = zoom / this.zoom;
    return new BoardView(
      centre.x - (centre.x - this.x) * factor,
      centre.y - (centre.y - this.y) * factor,
      zoom,
    );
  }

  /**
   * Whether this view shows a box of the board: `IN_SIGHT_PX` of it each way, inside the part of
   * the slot the shell's chrome leaves free. A box that is smaller than that on screen has to be
   * in sight whole.
   */
  shows(bounds: Bounds, size: Size, insets: Insets): boolean {
    const left = this.x + bounds.x * this.zoom;
    const top = this.y + bounds.y * this.zoom;
    const width = bounds.width * this.zoom;
    const height = bounds.height * this.zoom;
    const seenWidth =
      Math.min(left + width, size.width - insets.right) - Math.max(left, insets.left);
    const seenHeight =
      Math.min(top + height, size.height - insets.bottom) - Math.max(top, insets.top);
    return seenWidth >= Math.min(IN_SIGHT_PX, width) && seenHeight >= Math.min(IN_SIGHT_PX, height);
  }
}

/** What the view code needs of a board. A `CollaborativeBoard` fits. */
export interface ViewedBoard {
  getViewState(): unknown;
  setViewState(state: unknown): void;
  contentBounds(): Bounds | undefined;
}

/** The element a board is attached to, as far as its view is computed from it. */
export type ViewBox = Pick<HTMLElement, "clientWidth" | "clientHeight">;

/** The board holds its zoom between 10 % and 400 % and takes any other one for the nearer end. */
export const BOARD_MIN_ZOOM = 0.1;
export const BOARD_MAX_ZOOM = 4;

/**
 * The size of the element a board is attached to.
 */
export class SlotSize implements Size {
  readonly width: number;
  readonly height: number;

  constructor(box: ViewBox) {
    this.width = box.clientWidth;
    this.height = box.clientHeight;
  }
}

/**
 * The board's zoom as the shell steps, fits and reads it.
 */
export class BoardZoom implements ZoomTarget {
  /** The next zoom on the shell's raster: from 100 % one step up is 135 %. */
  static stepOnRaster(zoom: number, direction: 1 | -1): number {
    const level = Math.round(Math.log10(zoom) / ZOOM_STEP) * ZOOM_STEP + ZOOM_STEP * direction;
    return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, 10 ** level));
  }

  readonly #options: ZoomTargetOptions;
  readonly #listeners = new Set<() => void>();
  #stopListening: (() => void) | undefined;

  constructor(options: ZoomTargetOptions) {
    this.#options = options;
  }

  readonly #tell = (): void => {
    for (const listener of [...this.#listeners]) listener();
  };

  #show(view: BoardView): void {
    this.#options.modeler.setViewState(view);
    // the readout follows in this frame, whatever tells of the board's own view changes
    this.#tell();
  }

  static #hasExtent(bounds: Bounds | undefined): boolean {
    return bounds !== undefined && (bounds.width > 0 || bounds.height > 0);
  }

  readonly zoom = (): number =>
    Math.round(BoardView.ofBoard(this.#options.modeler).zoom * 1000) / 1000;

  readonly stepZoom = (direction: 1 | -1): void => {
    const { modeler, slot } = this.#options;
    const now = BoardView.ofBoard(modeler);
    // Below the shell's range a step out would be held at 20 %, which zooms in.
    if (direction < 0 ? !canZoomOut(now.zoom) : !canZoomIn(now.zoom)) return;
    this.#show(now.zoomedAbout(BoardZoom.stepOnRaster(now.zoom, direction), new SlotSize(slot)));
  };

  readonly zoomToActual = (): void => {
    const { modeler, slot } = this.#options;
    this.#show(BoardView.ofBoard(modeler).zoomedAbout(1, new SlotSize(slot)));
  };

  readonly fit = (): void => {
    const options = this.#options;
    const { modeler, slot } = options;
    const fitted = fittedView(modeler.contentBounds(), new SlotSize(slot), options.insets());
    if (fitted) this.#show(fitted);
  };

  readonly canFit = (): boolean => BoardZoom.#hasExtent(this.#options.modeler.contentBounds());

  readonly onChange = (listener: () => void): (() => void) => {
    const options = this.#options;
    const listeners = this.#listeners;
    listeners.add(listener);
    if (!this.#stopListening) {
      const stops = [options.onView(this.#tell), options.onContent(this.#tell)];
      this.#stopListening = () => stops.forEach((stop) => stop());
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      this.#stopListening?.();
      this.#stopListening = undefined;
    };
  };

  // The pane takes the board's keys. The shell's own search for a canvas would find the svg of
  // a model's editor, inside a preview that takes no focus.
  readonly focus = (): void =>
    this.#options.slot
      .querySelector<HTMLElement>(".react-flow__pane")
      ?.focus({ preventScroll: true });
}

// The raster of diagram-js's ZoomScroll, on which the shell's own viewport steps every other
// modeler: ten steps over the shell's range, in log space.
const ZOOM_STEP = Math.log10(ZOOM_MAX / ZOOM_MIN) / 10;

/**
 * The view that shows the content in the middle of the box minus the insets, at the largest
 * scale that fits and at most at 100 %: the shell's rule, with the insets as the only margin.
 * Undefined where there is nothing to fit or no box to fit into.
 */
export function fittedView(
  bounds: Bounds | undefined,
  size: Size,
  insets: Insets,
): BoardView | undefined {
  const box = bounds ? fitViewbox(bounds, size, insets) : undefined;
  const centre = freeRectCenter(size, insets);
  if (!bounds || !box || !centre) return undefined;
  // content too large for the board's smallest zoom stays centred and is cut at its edges
  const zoom = Math.max(BOARD_MIN_ZOOM, box.scale);
  return BoardView.of({
    x: centre.x - (bounds.x + bounds.width / 2) * zoom,
    y: centre.y - (bounds.y + bounds.height / 2) * zoom,
    zoom,
  });
}

export interface ZoomTargetOptions {
  /** the board */
  modeler: ViewedBoard;
  /** the element the board is attached to */
  slot: ViewBox & Pick<HTMLElement, "querySelector">;
  /** the shell's insets for what is open at the moment of a fit */
  insets(): Insets;
  /** a view the board changed by itself: a wheel, a pan, the move to a model that is armed */
  onView(listener: () => void): () => void;
  /** a change of the content, after which there may be something to fit, or nothing any more */
  onContent(listener: () => void): () => void;
}
