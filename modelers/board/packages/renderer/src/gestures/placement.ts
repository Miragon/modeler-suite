import type { Point } from "@miragon/board-schema-model";
import { useReactFlow, useStoreApi } from "@xyflow/react";
import { useBoardContext, type BoardFlowEdge, type BoardFlowNode } from "../runtime/index.js";

// ── the board's centre, and selecting what was just added ────────────────────

/** what the add actions need of React Flow: where a new node goes, and a way to select it */
export function useBoardPlacement(): { centre(): Point; select(nodeId: string): void } {
  const flow = useReactFlow<BoardFlowNode, BoardFlowEdge>();
  const flowStore = useStoreApi<BoardFlowNode, BoardFlowEdge>();
  const { gestures } = useBoardContext();
  return {
    centre: () => gestures.nextPlace(flow, flowStore.getState().domNode),
    select(nodeId) {
      // the node reaches React Flow's store a commit or two after the board document has it
      const now = (): boolean => {
        const state = flowStore.getState();
        if (!state.nodeLookup.has(nodeId)) return false;
        // like a click on it: this node selected, every other node and arrow not
        state.addSelectedNodes([nodeId]);
        return true;
      };
      if (now()) return;
      const stop = flowStore.subscribe(() => {
        if (now()) stop();
      });
      setTimeout(stop, 2000);
    },
  };
}
