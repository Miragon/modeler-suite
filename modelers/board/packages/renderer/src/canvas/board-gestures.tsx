/**
 * The board's gestures that belong to no single node, and what the toolbar's add actions share
 * with them:
 *
 * - while a node is dragged, the group that would take it shows so (the drop itself, with the
 *   membership, is one write of board-flow.tsx: board-actions.ts writeDrop);
 * - an arrow drawn from a handle and released on a node, not on one of its handles, ends at that
 *   node's nearest side (React Flow itself connects only within reach of a handle);
 * - an image file pasted or dropped onto the board becomes a repository file and an image node;
 *   inside the armed editor both are the editor's, and the board takes neither;
 * - the board zoom reaches the stylesheet, so that arrow heads, labels and handles keep a size on
 *   screen one can read and grab when the board is zoomed out.
 *
 * Everything listens: nothing here is in the way of a node's or an editor's own events. Each
 * write is one gesture of the board store at the END of the user's gesture.
 */
import type { Point } from "@miragon/board-schema-model";
import { useReactFlow, useStore, useStoreApi } from "@xyflow/react";
import { ImagePlus } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { ArmedEditor } from "../arming/index.js";
import {
  type BoardContextValue,
  type BoardFlowEdge,
  type BoardFlowNode,
  useBoardContext,
} from "../runtime/index.js";
import { ImageImport } from "../gestures/index.js";
import {
  formatBytes,
  IMAGE_LIMIT_BYTES,
  IMAGE_TYPE_NAMES,
  sideOf,
  BoardLayout,
} from "../store/index.js";

/**
 * What the gestures read of the board and of an event: how far out the board is, and what is
 * under or in a paste or a drag.
 */
class GestureReading {
  constructor(private readonly target: EventTarget | null) {}

  /** how far out the board is, in three steps: what a handle's size on screen is styled against */
  static viewOf(zoom: number): string {
    return zoom >= 0.75 ? "near" : zoom >= 0.4 ? "mid" : "far";
  }

  /** an input, a text field or an armed editor under the event: a paste there is theirs */
  takesText(): boolean {
    return (
      this.target instanceof Element &&
      this.target.closest("input, textarea, [contenteditable], .nokey") !== null
    );
  }

  static carriesFiles(event: DragEvent): boolean {
    return event.dataTransfer?.types.includes("Files") === true;
  }
}

// ── the component ────────────────────────────────────────────────────────────

/** how near (in screen px) to a node an arrow's loose end still lands on it */
const ARROW_REACH_PX = 12;
/** the edge layers that scale their chrome against the board zoom (board.css, --board-zoom) */
const ZOOM_AWARE = ".react-flow__edges, .react-flow__edgelabel-renderer";

/** Renders nothing but the hint while a file is dragged over the page. Mounted once, inside <ReactFlow>. */
export function BoardGestures() {
  const board = useBoardContext();
  const { host: boardHost, store, subscribeViewport, inputScope, gestures } = board;
  const flow = useReactFlow<BoardFlowNode, BoardFlowEdge>();
  const flowStore = useStoreApi<BoardFlowNode, BoardFlowEdge>();
  const host = useStore((state) => state.domNode);
  const [dropping, setDropping] = useState(false);

  useReceivingGroups(flowStore, store, gestures);
  useLooseArrowEnds(flowStore, store);

  // The board zoom for the stylesheet, with no React render per zoom tick:
  // - as --board-zoom on the two edge layers, so arrow heads and labels keep a least size on
  //   screen. Not on the board's root: a custom property restyles everything below its element,
  //   and that would be every node and every editor on each tick.
  // - as data-board-view on the root, in three steps, for the handles: an attribute restyles only
  //   what a selector names, and it changes only when a step is crossed.
  useEffect(() => {
    if (!host) return;
    let applied = Number.NaN;
    const apply = (zoom: number): void => {
      if (zoom === applied) return;
      applied = zoom;
      for (const layer of host.querySelectorAll<HTMLElement>(ZOOM_AWARE)) {
        layer.style.setProperty("--board-zoom", String(zoom));
      }
      if (host.dataset.boardView !== GestureReading.viewOf(zoom))
        host.dataset.boardView = GestureReading.viewOf(zoom);
    };
    apply(flowStore.getState().transform[2]);
    const stop = subscribeViewport((viewport) => apply(viewport.zoom));
    return () => {
      stop();
      delete host.dataset.boardView;
    };
  }, [host, flowStore, subscribeViewport]);

  // images: paste and drop
  useEffect(() => {
    const centre = (): Point => gestures.nextPlace(flow, host);
    // scope "board": what is aimed at a control beside the board is the page's
    const ours = (event: Event): boolean =>
      inputScope === "page" ||
      (event.target instanceof Node && host?.contains(event.target) === true);
    const onPaste = (event: ClipboardEvent): void => {
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.length === 0 || new GestureReading(event.target).takesText() || !ours(event))
        return;
      event.preventDefault();
      void new ImageImport({ host: boardHost, store }).run(files, centre());
    };
    let idle: ReturnType<typeof setTimeout> | undefined;
    const onDragOver = (event: DragEvent): void => {
      if (!GestureReading.carriesFiles(event) || !ours(event)) return;
      // without this the browser would leave the page for the dropped file
      event.preventDefault();
      // over the armed editor the file is the editor's, as a paste there is: no hint, and the
      // drop effect stays the editor's to choose
      const editors = new ArmedEditor(event.target).holds();
      if (event.dataTransfer && !editors) event.dataTransfer.dropEffect = "copy";
      setDropping(!editors);
      // dragleave fires for every element the pointer crosses: the hint goes when dragover stops coming
      clearTimeout(idle);
      idle = setTimeout(() => setDropping(false), 200);
    };
    const onDrop = (event: DragEvent): void => {
      if (!GestureReading.carriesFiles(event) || !ours(event)) return;
      event.preventDefault();
      clearTimeout(idle);
      setDropping(false);
      if (new ArmedEditor(event.target).holds()) return;
      const files = [...(event.dataTransfer?.files ?? [])];
      const onBoard = event.target instanceof Node && host?.contains(event.target) === true;
      const at = onBoard
        ? flow.screenToFlowPosition({ x: event.clientX, y: event.clientY })
        : centre();
      void new ImageImport({ host: boardHost, store }).run(files, at);
    };
    document.addEventListener("paste", onPaste);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      clearTimeout(idle);
      document.removeEventListener("paste", onPaste);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [flow, host, boardHost, store, inputScope, gestures]);

  if (!host || !dropping) return null;
  return createPortal(
    <div className="board-drop-hint" role="status">
      <div className="board-drop-hint__card">
        <ImagePlus aria-hidden />
        <strong>Drop to add an image</strong>
        <span>
          {IMAGE_TYPE_NAMES}, up to {formatBytes(IMAGE_LIMIT_BYTES)}. It becomes a file of the
          repository.
        </span>
      </div>
    </div>,
    host,
  );
}

/** groups and arrows of `BoardGestures`, as hooks of their own: called where their effects stood */
function useReceivingGroups(
  flowStore: ReturnType<typeof useStoreApi<BoardFlowNode, BoardFlowEdge>>,
  store: BoardContextValue["store"],
  gestures: BoardContextValue["gestures"],
): void {
  // groups: who would take the dragged node. Who took it is written with the drop itself, in one
  // gesture (board-flow.tsx: onNodeDragStop, board-actions.ts: writeDrop)
  useEffect(() => {
    let dragged = false;
    const stop = flowStore.subscribe((state, previous) => {
      if (state.nodes === previous.nodes) return;
      const now = new Set<string>();
      for (const node of state.nodes) if (node.dragging) now.add(node.id);
      if (now.size === 0 && !dragged) return;
      dragged = now.size > 0;
      if (!dragged) {
        gestures.setReceiving(new Set());
        return;
      }
      const view = store.getSnapshot();
      const takers = new Set<string>();
      for (const id of now) {
        const node = state.nodeLookup.get(id);
        if (!node || node.type === "group") continue;
        const { x, y } = node.internals.positionAbsolute;
        const centre = {
          x: x + (node.measured.width ?? 0) / 2,
          y: y + (node.measured.height ?? 0) / 2,
        };
        const group = BoardLayout.of(view).groupAround(centre, node.parentId);
        if (group !== undefined && group !== node.parentId) takers.add(group);
      }
      gestures.setReceiving(takers);
    });
    return () => {
      stop();
      gestures.setReceiving(new Set());
    };
  }, [flowStore, store, gestures]);
}

function useLooseArrowEnds(
  flowStore: ReturnType<typeof useStoreApi<BoardFlowNode, BoardFlowEdge>>,
  store: BoardContextValue["store"],
): void {
  // arrows: a connection released on a node, away from its handles
  useEffect(
    () =>
      flowStore.subscribe((state, previous) => {
        const was = previous.connection;
        if (state.connection === was || !was.inProgress || state.connection.inProgress) return;
        // within reach of a handle React Flow decided itself: it connected (onConnect) or refused
        if (was.toHandle) return;
        const [x, y, zoom] = state.transform;
        // the pointer is kept in the board element's px
        const point = { x: (was.pointer.x - x) / zoom, y: (was.pointer.y - y) / zoom };
        const from = sideOf(was.fromHandle.id);
        const to = BoardLayout.of(store.getSnapshot()).arrowEndAt(
          point,
          ARROW_REACH_PX / zoom,
          was.fromNode.id,
        );
        if (from && to) store.addArrow({ node: was.fromNode.id, side: from }, to);
      }),
    [flowStore, store],
  );
}
