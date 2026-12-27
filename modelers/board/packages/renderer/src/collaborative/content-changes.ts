/** A part of the contract factory (collaborative.tsx): the document's change event (L3). */
import type * as Y from "yjs";

import { BOARD_AMEND, BOARD_LOCAL, BoardStore } from "../store/index.js";
import type { BoardSession, ViewControl } from "./view.js";

/**
 * This board's own gestures, its history and its amends, nothing else, for the listeners a host
 * registered.
 */
export class ContentChanges {
  readonly #listeners = new Set<() => void>();
  /** a shared document that had no node when the canvas was attached: its first fit is still to come */
  #unfitted = false;

  constructor(
    private readonly session: BoardSession,
    private readonly store: BoardStore,
    private readonly view: Pick<ViewControl, "contentBounds" | "fitted" | "setView">,
    private readonly firstView: BoardSession["view"],
  ) {}

  /** a shared document without a node: fitted when the first one arrives */
  waitForFirstNode(): void {
    this.#unfitted = true;
  }

  onContentChanged(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }

  clear(): void {
    this.#listeners.clear();
  }

  readonly onTransaction = (transaction: Y.Transaction): void => {
    const { session, store, view, firstView } = this;
    const { doc } = store;
    const listeners = this.#listeners;
    if (session.destroyed) return;
    const { origin } = transaction;
    const own = origin === BOARD_LOCAL || origin === store.undo || origin === BOARD_AMEND;
    if (this.#unfitted && (session.view !== firstView || view.contentBounds())) {
      // Once, with the first node, unless the host or an import chose a view meanwhile. A node
      // this board's own gesture made stands where the person put it: no fit moves it
      this.#unfitted = false;
      if (!own && session.view === firstView) view.setView(view.fitted());
    }
    if (!own) {
      // a peer's change of a shared document, or an import: no event, and the next gesture is
      // compared with the text as it is now
      session.lastText = BoardStore.textOf(doc);
      return;
    }
    // a gesture writes its attributes changed or not (board-doc.ts): one that left the text as it was is no change
    const text = BoardStore.textOf(doc);
    if (text === session.lastText) return;
    session.lastText = text;
    for (const listener of [...listeners]) {
      // a listener may destroy the board
      if (session.destroyed) return;
      // or take a later one off, which is then not called either (contract 1.6)
      if (!listeners.has(listener)) continue;
      listener();
    }
  };
}
