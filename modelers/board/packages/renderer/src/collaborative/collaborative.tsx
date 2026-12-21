/**
 * The board as a MODULE a host mounts. `createCollaborativeModeler()` gives the React Flow board
 * under the contract every Miragon modeler implements (@miragon/modeler-api: text in, text out, a
 * change event, view state), so a host that holds the board file as text drives it like any other
 * modeler: a VS Code custom editor, the suite's web app, designIQ's text lane. The laws are the
 * contract's (L1 to L7); module/kit-main.ts runs the contract's own conformance kit against this.
 *
 * What the host brings: the files a board links, with their live text (`host`). What the board
 * owns: its document, its history and its view.
 */
import { MODELER_API_VERSION } from "@miragon/modeler-api";
import * as Y from "yjs";

import type { BoardArming, BoardOptions } from "../arming/index.js";
import { BoardRuntimeFactory, boardRuntimes, type HeldMoves } from "../runtime/index.js";
import { BoardStore } from "../store/index.js";
import { type BoardModelerOptions, type CollaborativeBoard, NOTATION } from "./api.js";
import { ContentChanges } from "./content-changes.js";
import { ElementsSurface } from "./elements.js";
import { BoardMount } from "./board-mount.js";
import { ImportQueue } from "./imports.js";
import { MirroredSelection } from "./selection.js";
import { type BoardSession, BoardViewControl } from "./view.js";

/** an embedded board: overlay with the product's editors, the final arm rules, the view the module sets */
const PARAMS: BoardOptions = {
  viewport: { x: 0, y: 0, zoom: 1 },
  arm: null,
  armzoom: null,
  armedzoom: null,
  armreturn: null,
  armmotion: null,
};

/**
 * A board as a collaborative modeler: the editing mount. `meta` is
 * `{ notation: NOTATION, apiVersion: MODELER_API_VERSION, editable: true }`.
 *
 * Text in, text out. `importText` reads a board file strictly and refuses what it could not
 * write back (L7), reconciles it into the live document without a change event (L1), empties
 * the history (L4) and resolves once the canvas has drawn it. Imports run one after another in
 * call order, each in a microtask of its own, so one called from a listener waits for the
 * command that called the listener. An accepted import gives up a move by the arrow keys that
 * still waits to be written, and leaves the view alone while a model is armed or the board moves
 * to arm one. `onContentChanged` reports this board's own gestures, its undo and its redo and
 * its amends (a model's path that follows a rename), and nothing else. View state is
 * `{ x, y, zoom }` (a `Viewport`), the zoom held between 0.1 and 4.
 *
 * `destroy()` stops every delivery at once, gives up an image that is still read or stored,
 * writes a move by the arrow keys that still waits into the document, and unmounts the canvas a
 * microtask later: a host may call it from a listener that a React event handler is still
 * running. `board.unmounted` says when the canvas and every editor of a model node are gone.
 *
 * Not offered yet: a viewer mount, `interaction`, `appearance`, an image export and a text merge.
 */
export function createCollaborativeModeler(options: BoardModelerOptions = {}): CollaborativeBoard {
  const doc = options.liveDocument ?? new Y.Doc();
  const store = new BoardStore(doc);
  const session: BoardSession = {
    flow: null,
    view: { x: 0, y: 0, zoom: 1 },
    host: null,
    element: null,
    root: null,
    destroyed: false,
    lastText: "",
  };
  /** the view a board starts with: still this object until an import or the host sets one */
  const firstView = session.view;
  let settleMounted!: () => void;
  const mounted = new Promise<void>((resolve) => {
    settleMounted = resolve;
  });
  let settleGone!: () => void;
  const gone = new Promise<void>((resolve) => {
    settleGone = resolve;
  });
  let settleUnmounted!: () => void;
  const unmounted = new Promise<void>((resolve) => {
    settleUnmounted = resolve;
  });
  /** what the canvas hands in while it is mounted: the arm rules at work, the moves it holds back */
  let arming: BoardArming | null = null;
  let held: HeldMoves | null = null;

  const mirror = new MirroredSelection(session, store);

  const runtime = new BoardRuntimeFactory(PARAMS, {
    store,
    host: options.host ?? {},
    // a host that owns the document's history (VS Code) passes false, and the keys reach it
    undoRedoKeys: options.undoRedoKeys !== false,
    onFlow(instance) {
      if (!instance) {
        if (session.flow) session.view = session.flow.getViewport();
        session.flow = null;
        return;
      }
      session.flow = instance;
      // what an import's fit or the host asked for before the canvas existed
      void instance.setViewport(session.view);
      settleMounted();
    },
    onSelection: (ids) => void (session.destroyed || mirror.setSelection(ids)),
    onArming: (next) => void (arming = next),
    onHeldMoves: (next) => void (held = next),
  }).create();
  // an import that waits for the canvas stops waiting when the board goes
  const mountedOrGone = Promise.race([mounted, gone]);
  const view = new BoardViewControl(session, store, options, mountedOrGone).control();

  // ── the document's change event (L3): this board's own gestures, its history and its amends, nothing else ──
  const changes = new ContentChanges(session, store, view, firstView);
  session.lastText = BoardStore.textOf(doc);
  doc.on("afterTransaction", changes.onTransaction);

  const { importText } = new ImportQueue(session, store, options, view, {
    dropHeld: () => held?.drop(),
    // a node the import took away is edited no longer: isModel asks the document as it is now
    editsModel: () =>
      [runtime.armedId(), arming?.state().target].some(
        (id) => typeof id === "string" && runtime.isModel(id),
      ),
  });
  const elements = new ElementsSurface(session, store, mirror, view).surface();

  const mount = new BoardMount({
    session,
    firstView,
    view,
    changes,
    mirror,
    store,
    runtime,
    options,
    settleGone,
    settleUnmounted,
    held: () => held,
  });

  const modeler: CollaborativeBoard = {
    meta: { notation: NOTATION, apiVersion: MODELER_API_VERSION, editable: true },

    attachTo: (target) => mount.attachTo(target),

    importText,

    exportText: () => BoardStore.textOf(doc),

    onContentChanged(listener) {
      return changes.onContentChanged(listener);
    },

    getViewState: () => (session.flow ? session.flow.getViewport() : { ...session.view }),
    setViewState(state) {
      const next = BoardViewControl.asViewport(state);
      if (next && !session.destroyed) view.setView(next);
    },

    contentBounds: view.contentBounds,
    elements,

    destroy: () => mount.destroy(),

    board: {
      store,
      undo: () => void store.undo.undo(),
      redo: () => void store.undo.redo(),
      mounted,
      unmounted,
    },
  };
  boardRuntimes.register(modeler, runtime);
  return modeler;
}
