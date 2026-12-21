/**
 * A group: a labelled frame that holds nodes. Its members are React Flow children of it, with
 * positions relative to the frame, so moving the group writes the group's own line of the board
 * file and nothing else. Who is a member is decided when a node's drag ends (board-actions.ts
 * writeDrop, called by board-flow.tsx): the node whose centre lies in the frame.
 *
 * Only the frame's border and its label take the pointer. The inside is board ground: a drag
 * there pans the board and a click clears the selection, even on a group that covers half of it.
 */
import { SIDES } from "@miragon/board-schema-model";
import { type NodeProps, NodeResizer } from "@xyflow/react";

import { type BoardFlowNode, useBoardContext } from "../runtime/index.js";
import { useReceiving, useZoomVar } from "../gestures/index.js";
import { InlineEdit } from "../parts/index.js";

export function GroupNode({ id, data, selected }: NodeProps<BoardFlowNode>) {
  const { store } = useBoardContext();
  const receiving = useReceiving(id);
  // the label keeps a readable size when the board is zoomed out: a group's name is what an overview is read by
  const frame = useZoomVar<HTMLDivElement>();
  return (
    <>
      <div ref={frame} className="board-group" data-receiving={receiving}>
        {SIDES.map((side) => (
          <span key={side} className="board-group__edge" data-side={side} />
        ))}
        <InlineEdit
          className="board-group__label"
          value={data.element.attrs.text ?? ""}
          placeholder="Group"
          label="Group name"
          onCommit={(text) => store.writeText(id, text)}
        />
      </div>
      {/* after the frame: its controls lie over the frame's border, which is what moves the group */}
      <NodeResizer
        isVisible={selected}
        minWidth={160}
        minHeight={120}
        onResizeEnd={(_event, box) => store.writeGroupResize(id, box)}
      />
    </>
  );
}
