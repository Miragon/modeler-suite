/** A part of the contract factory (collaborative.tsx): `attachTo()` and `destroy()`, the canvas of a board. */
import { createRoot } from "react-dom/client";

import { Board } from "../canvas/index.js";
import type { BoardRuntime, HeldMoves } from "../runtime/index.js";
import type { BoardStore } from "../store/index.js";
import type { BoardModelerOptions } from "./api.js";
import type { ContentChanges } from "./content-changes.js";
import type { SelectionMirror } from "./selection.js";
import type { BoardSession, ViewControl } from "./view.js";

interface MountParts {
  readonly session: BoardSession;
  /** the view a board starts with */
  readonly firstView: BoardSession["view"];
  readonly view: Pick<ViewControl, "contentBounds" | "fitted">;
  readonly changes: ContentChanges;
  readonly mirror: SelectionMirror;
  readonly store: BoardStore;
  readonly runtime: BoardRuntime;
  readonly options: Pick<BoardModelerOptions, "liveDocument" | "fitOnImport">;
  readonly settleGone: () => void;
  readonly settleUnmounted: () => void;
  /** the moves the canvas holds back at the moment of the end */
  readonly held: () => HeldMoves | null;
}

/**
 * The canvas of a board in the host's element, and the end of the board: every delivery stops at
 * once, the canvas unmounts a microtask later.
 */
export class BoardMount {
  readonly #parts: MountParts;

  constructor(parts: MountParts) {
    this.#parts = parts;
  }

  attachTo(target: Element): void {
    const { session, firstView, view, changes, runtime, options } = this.#parts;
    if (session.destroyed || session.root) return;
    session.host = target;
    // a shared document has its content before any import: fitted once, here, unless an import
    // or the host chose a view before. One that has no node yet (a provider hands its document
    // out before its first sync) is fitted when the first one arrives
    if (options.liveDocument && options.fitOnImport !== false && session.view === firstView) {
      if (view.contentBounds()) session.view = view.fitted();
      else changes.waitForFirstNode();
    }
    session.element = document.createElement("div");
    session.element.className = "board-module";
    session.element.style.cssText = "width:100%;height:100%";
    target.appendChild(session.element);
    session.root = createRoot(session.element);
    session.root.render(<Board runtime={runtime} />);
  }

  destroy(): void {
    const { session, changes, mirror, store, runtime, options, settleGone, settleUnmounted } =
      this.#parts;
    const { doc } = store;
    if (session.destroyed) return;
    session.destroyed = true;
    changes.clear();
    mirror.selectionListeners.clear();
    doc.off("afterTransaction", changes.onTransaction);
    settleGone();
    // an image that is still read or stored is given up: it writes no node behind the board
    store.end();
    if (session.flow) session.view = session.flow.getViewport();
    const [mountedRoot, mountedElement] = [session.root, session.element];
    session.root = null;
    // not inside React's own work: a host may call this from a change listener that a React
    // event handler is still running
    queueMicrotask(() => {
      mountedRoot?.unmount();
      mountedElement?.remove();
      // The unmount destroyed every editor the board holds, and one its host hands in later is
      // destroyed as it comes. The host hears of the end after the document's end below, and
      // also when that throws
      void runtime.editorsAnswered().then(settleUnmounted);
      store.destroy();
      // a document the host handed in is the host's, and other people may still share it
      if (!options.liveDocument) doc.destroy();
    });
    // What the person moved is theirs: it reaches the document before the board goes, and no
    // listener is left to hear of it. Last and caught, since a shared document has observers
    // of the host's: one that throws at this write does not keep the board from going
    try {
      this.#parts.held()?.write();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[board]", `the last write of a destroyed board failed: ${message}`, error);
    }
  }
}
