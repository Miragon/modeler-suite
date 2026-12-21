/**
 * The view of a board, kept by its host between two lives of the page: a webview that VS Code
 * builds anew (a reload, a restored window), a browser tab that is reloaded. The board file
 * holds no view, so where a person looked last is the host's to keep.
 *
 * A kept view takes the place of the first fit only where it still makes sense for the board
 * that is there now. The editor cannot know which text a kept view was a view of, since a file
 * may change while its page is away, so the test is what a person would see: a view that shows
 * none of the board's nodes is not restored, because an empty canvas reads as an empty board.
 * Each node is asked by its own box. The box around all of them is no measure: a view between
 * two groups of nodes that lie far apart is inside that box and shows nothing.
 * A host keeps one place per document.
 */
import type { Bounds, Insets, Size } from "@miragon/modeler-shell/core";
import type { IdeEditorState } from "@miragon/modeler-shell/ide";

import type { ViewSubscription } from "./view-events.js";
import { BOARD_MAX_ZOOM, BOARD_MIN_ZOOM, BoardView, type ViewedBoard } from "./zoom-target.js";

/**
 * Where a host keeps what an editor wants back after a reload, by key. The shell's
 * `IdeEditorState` fits: in VS Code it is the webview's state. Neither call may throw.
 */
export type KeptState = Pick<IdeEditorState, "read" | "write">;

/** The board's key in the host's place. Every other key there is somebody else's. */
export const BOARD_VIEW_KEY = "boardView";

/** A pan, a wheel and the move to an armed model change the view with every frame. */
export const VIEW_REST_MS = 250;

/**
 * A view a host kept, as a view of this board, and the keeper of the board's view.
 */
export class KeptView implements ViewKeeper {
  /** What a host kept, as a view of a board: undefined for nothing and for any other value. */
  static parse(value: unknown): BoardView | undefined {
    const view = BoardView.parse(value);
    // The board would take a zoom outside its range for the nearer end: no view it ever had.
    if (!view || view.zoom < BOARD_MIN_ZOOM || view.zoom > BOARD_MAX_ZOOM) return undefined;
    return view;
  }

  /**
   * The kept view where it is one and shows one of this board's boxes in this slot. `boxes` are
   * the boxes of what the board draws, each in board coordinates: none for an empty board.
   */
  static showing(
    value: unknown,
    boxes: readonly Bounds[],
    size: Size,
    insets: Insets,
  ): BoardView | undefined {
    const view = KeptView.parse(value);
    if (!view) return undefined;
    return boxes.some((box) => view.shows(box, size, insets)) ? view : undefined;
  }

  readonly #modeler: Pick<ViewedBoard, "getViewState">;
  readonly #place: Pick<KeptState, "write">;
  readonly #onView: ViewSubscription;
  readonly #restMs: number;
  #last: BoardView | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #stopListening: (() => void) | undefined;

  /**
   * Keeps the board's view in the host's place: one write once the view rested, and none while
   * it is the view that was kept last. In VS Code a write is a message to the editor, so a write
   * per frame of a pan would be sixty a second.
   */
  constructor(options: ViewKeeperOptions) {
    const { modeler, place, onView } = options;
    this.#modeler = modeler;
    this.#place = place;
    this.#onView = onView;
    this.#restMs = options.restMs ?? VIEW_REST_MS;
  }

  readonly #keep = (): void => {
    this.#timer = undefined;
    const now = BoardView.ofBoard(this.#modeler);
    if (this.#last && now.equals(this.#last)) return;
    this.#last = now;
    this.#place.write(BOARD_VIEW_KEY, now);
  };

  start(): void {
    if (this.#stopListening) return;
    this.#last = BoardView.ofBoard(this.#modeler);
    this.#stopListening = this.#onView(() => {
      clearTimeout(this.#timer);
      this.#timer = setTimeout(this.#keep, this.#restMs);
    });
  }

  stop(): void {
    if (!this.#stopListening) return;
    this.#stopListening();
    this.#stopListening = undefined;
    clearTimeout(this.#timer);
    // also a view the watch has not told of yet: it looks once per frame
    this.#keep();
  }
}

interface ViewKeeper {
  /**
   * The first view stands, restored or fitted: it is the app's own and is not kept. From now on
   * a view that differs from the one kept last is kept once it rested.
   */
  start(): void;
  /**
   * Keeps the view the board has now, where it is not the one kept last, and keeps no more.
   * Called before the board goes, which answers with no view afterwards.
   */
  stop(): void;
}

export interface ViewKeeperOptions {
  modeler: Pick<ViewedBoard, "getViewState">;
  place: Pick<KeptState, "write">;
  /** tells when the board's view may have changed */
  onView: ViewSubscription;
  /** how long a view has to rest before it is kept; default `VIEW_REST_MS` */
  restMs?: number | undefined;
}
