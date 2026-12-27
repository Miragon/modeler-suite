/** A part of the contract factory (collaborative.tsx): the selection, as a host reads it. */
import type { BoardStore } from "../store/index.js";
import type { BoardSession } from "./view.js";

export interface SelectionMirror {
  /** the ids as they were set last; `elements.selection()` leaves out what left the canvas since */
  selected(): string[];
  readonly selectionListeners: Set<(ids: string[]) => void>;
  /** the ids of everything the canvas draws of the document */
  onCanvas(): Set<string>;
  /** takes a selection and tells the listeners, unless it is the one it holds */
  setSelection(ids: readonly string[]): void;
}

/**
 * The selection of the canvas, mirrored so that a host reads it at once.
 */
export class MirroredSelection implements SelectionMirror {
  // ── the selection: React Flow's, mirrored here so that a host reads it at once ──
  #selected: string[] = [];
  readonly #selectionListeners = new Set<(ids: string[]) => void>();

  constructor(
    private readonly session: Pick<BoardSession, "destroyed">,
    private readonly store: BoardStore,
  ) {}

  get selectionListeners(): Set<(ids: string[]) => void> {
    return this.#selectionListeners;
  }

  readonly selected = (): string[] => this.#selected;

  readonly onCanvas = (): Set<string> => {
    const snapshot = this.store.getSnapshot();
    return new Set([
      ...snapshot.nodes.map((node) => node.id),
      ...snapshot.edges.map((edge) => edge.id),
    ]);
  };

  readonly setSelection = (ids: readonly string[]): void => {
    const known = this.onCanvas();
    const next = ids.filter((id) => known.has(id));
    const selected = this.#selected;
    if (next.length === selected.length && next.every((id, index) => id === selected[index]))
      return;
    this.#selected = next;
    const selectionListeners = this.#selectionListeners;
    for (const listener of [...selectionListeners]) {
      // a listener may destroy the board
      if (this.session.destroyed) return;
      // or take a later one off, which is then not called either (contract 1.6)
      if (!selectionListeners.has(listener)) continue;
      listener([...next]);
    }
  };
}
