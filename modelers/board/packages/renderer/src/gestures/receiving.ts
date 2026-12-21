import { useSyncExternalStore } from "react";
import { useBoardContext } from "../runtime/index.js";

// ── which groups would take the node that is being dragged ───────────────────

/** true while a node is dragged that would join the group `id` if it were dropped now */
export function useReceiving(id: string): boolean {
  const { gestures } = useBoardContext();
  return useSyncExternalStore(gestures.subscribeReceiving, () => gestures.isReceiving(id));
}
