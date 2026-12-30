/**
 * Live presence on the board itself: the cursors of the other people who have this board open
 * and outlines around the nodes they selected, and this person's own cursor and selection for
 * them. The look is the product's (lib/presence-canvas.ts: the arrow, the name chip on the
 * peer's colour, a 1.5 px outline 3 px off the box); the coordinates are the board's.
 *
 * Drawn inside React Flow's viewport, so a cursor lies on the same spot of the board for peers
 * at another pan and zoom; the glyphs are scaled back to keep their size on screen.
 *
 * Inside an ARMED editor this person's board cursor is taken back: there the model's own editor
 * publishes it in the model's room, in model coordinates, and every board that shows that model
 * draws it in its preview (overlay-surface.tsx). Two cursors for one pointer otherwise.
 */
import { absoluteBoxes, type Box } from "@miragon/board-schema-model";
import { useOnSelectionChange, useReactFlow, useStore, ViewportPortal } from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { ArmedEditor } from "../arming/index.js";
import {
  type BoardFlowEdge,
  type BoardFlowNode,
  useBoardContext,
  useBoardZoom,
} from "../runtime/index.js";
import { boardScreen } from "../screen/index.js";
import type { BoardCanvasPresence, BoardPeer, BoardPresence } from "../host/index.js";
import { PresenceFormat } from "./presence-format.js";

/** publish cadence for pointer moves: awareness is a broadcast, not a stream (as on every canvas) */
const PUBLISH_MS = 33;
/** outlines per peer, published and drawn: awareness repeats the whole state with every cursor tick */
const MAX_OUTLINES = 50;
/** the product's cursor glyph (lib/presence-canvas.ts) */
const ARROW = "M0,0 L0,14 L4,10.5 L6.5,16 L9,15 L6.5,9.5 L11,9.5 Z";

/** A peer's selection, as far as the board outlines it. */
class OutlinedSelection {
  constructor(
    private readonly selection: readonly unknown[],
    private readonly boxes: ReadonlyMap<string, Box>,
  ) {}

  /**
   * Where a peer without a pointer (an agent, an editor that shares its selection only) is named:
   * the first node of its selection that is outlined.
   */
  firstBox(): Box | undefined {
    for (const id of this.selection) {
      const box = typeof id === "string" ? this.boxes.get(id) : undefined;
      if (box) return box;
    }
    return undefined;
  }
}

export function BoardPresenceLayer() {
  const { presence } = useBoardContext().host;
  return presence ? <Presence presence={presence} /> : null;
}

function Presence({ presence }: { presence: BoardPresence }) {
  const { store } = useBoardContext();
  const flow = useReactFlow<BoardFlowNode, BoardFlowEdge>();
  const host = useStore((state) => state.domNode);
  const zoom = useBoardZoom();
  const view = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [peers, setPeers] = useState<BoardPeer[]>([]);
  useEffect(() => presence.onRemote(setPeers), [presence]);

  useLocalPresence(presence, host, flow);

  // ── the others ──
  const boxes = useMemo(() => absoluteBoxes(view), [view]);
  const scale = 1 / (zoom || 1);
  return (
    <ViewportPortal>
      <div className="board-presence" aria-hidden>
        {/* What the peers announced is untrusted input: a list that is no array is nobody, and an
            entry that is no peer or names no user is not drawn. Neither ends the layer */}
        {(Array.isArray(peers) ? peers : []).map((peer: BoardPeer | null | undefined) => {
          if (!peer?.user || !peer.canvas) return null;
          const color = new PresenceFormat(peer.user).color();
          const selection = Array.isArray(peer.canvas.selection)
            ? peer.canvas.selection.slice(0, MAX_OUTLINES)
            : [];
          const { cursor } = peer.canvas;
          const shown = cursor !== null && Number.isFinite(cursor?.x) && Number.isFinite(cursor?.y);
          const labelled = shown ? undefined : new OutlinedSelection(selection, boxes).firstBox();
          return (
            <div key={peer.clientId} className="board-presence__peer" data-peer={peer.clientId}>
              {selection.map((id) => {
                const box = typeof id === "string" ? boxes.get(id) : undefined;
                // an arrow has no box of its own: only nodes are outlined
                if (!box) return null;
                return (
                  <div
                    key={id}
                    className="board-presence__outline"
                    data-agent={peer.user.kind === "agent"}
                    style={{
                      left: box.x,
                      top: box.y,
                      width: box.width,
                      height: box.height,
                      outlineColor: color,
                      // the same width and distance on screen at every zoom
                      outlineWidth: 1.5 * scale,
                      outlineOffset: 3 * scale,
                    }}
                  />
                );
              })}
              {shown && cursor ? (
                <div
                  className="board-presence__cursor"
                  style={{
                    transform: `translate(${cursor.x}px, ${cursor.y}px) scale(${scale})`,
                    color,
                  }}
                >
                  <svg className="board-presence__arrow" width="12" height="17" viewBox="0 0 12 17">
                    <path d={ARROW} />
                  </svg>
                  <span className="board-presence__name" style={{ backgroundColor: color }}>
                    {new PresenceFormat(peer.user).label()}
                  </span>
                </div>
              ) : null}
              {labelled ? (
                <div
                  className="board-presence__label"
                  style={{
                    // flush with the outline's outer edge, 4.5 px off the box on screen
                    transform: `translate(${labelled.x - 4.5 * scale}px, ${labelled.y - 4.5 * scale}px) scale(${scale})`,
                  }}
                >
                  <span className="board-presence__name" style={{ backgroundColor: color }}>
                    {new PresenceFormat(peer.user).label()}
                  </span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </ViewportPortal>
  );
}

/** this person's pointer and selection for `Presence`, as a hook of its own */
function useLocalPresence(
  presence: BoardPresence,
  host: HTMLDivElement | null,
  flow: ReturnType<typeof useReactFlow<BoardFlowNode, BoardFlowEdge>>,
): void {
  // ── this person: pointer and selection, throttled ──
  const local = useRef<BoardCanvasPresence>({ cursor: null, selection: [] });
  const timing = useRef<{ last: number; trailing?: ReturnType<typeof setTimeout> | undefined }>({
    last: 0,
  });
  const publishNow = useCallback((): void => {
    const state = timing.current;
    clearTimeout(state.trailing);
    state.trailing = undefined;
    state.last = Date.now();
    presence.setLocal({ cursor: local.current.cursor, selection: [...local.current.selection] });
  }, [presence]);
  useEffect(() => {
    if (!host) return undefined;
    const state = timing.current;
    const publishThrottled = (): void => {
      const due = state.last + PUBLISH_MS - Date.now();
      if (due <= 0) publishNow();
      else state.trailing ??= setTimeout(publishNow, due);
    };
    const leave = (): void => {
      if (local.current.cursor === null) return;
      local.current.cursor = null;
      publishNow();
    };
    const onMove = (event: PointerEvent): void => {
      // in the armed editor the model's own editor publishes the cursor, in the model's room
      if (new ArmedEditor(event.target).holds()) return leave();
      const at = flow.screenToFlowPosition(boardScreen.clientPoint(event));
      if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) return;
      local.current.cursor = { x: Math.round(at.x * 10) / 10, y: Math.round(at.y * 10) / 10 };
      publishThrottled();
    };
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", leave);
    return () => {
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", leave);
      clearTimeout(state.trailing);
      state.trailing = undefined;
      // drop this person's cursor for the peers right away
      presence.setLocal(null);
    };
  }, [host, flow, presence, publishNow]);
  useOnSelectionChange<BoardFlowNode, BoardFlowEdge>({
    onChange: useCallback(
      ({ nodes, edges }) => {
        local.current.selection = [
          ...nodes.map((node) => node.id),
          // a derived arrow is no element of the board
          ...edges.flatMap((edge) => (edge.data?.element ? [edge.id] : [])),
        ].slice(0, MAX_OUTLINES);
        // a selection is discrete: no reason to throttle
        publishNow();
      },
      [publishNow],
    ),
  });
}
