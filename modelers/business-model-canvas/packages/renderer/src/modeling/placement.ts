import {
  blockAt,
  slotAt,
  type BlockId,
  type BlockLayout,
  type BusinessModelCanvas,
  type Point,
} from "@miragon/business-model-canvas-schema-model";

export interface Placement {
  readonly blockId: BlockId;
  /** Among the block's stickies without the ones being placed. */
  readonly index: number;
  /** The slot as the canvas shows the block, with the stickies being placed still in it. */
  readonly slot: number;
  readonly block: BlockLayout;
}

export class StickyPlacement {
  constructor(private readonly canvas: BusinessModelCanvas) {}

  /** The block as shown with the stickies still in place, so no shrinking row moves it away. */
  at(placedIds: readonly string[], point: Point): Placement {
    const canvas = this.canvas;
    const rest = placedIds.reduce((current, id) => current.withoutSticky(id), canvas);
    const block = blockAt(canvas.layout(), point);
    const slot = slotAt(block, point, canvas.stickiesIn(block.blockId).length);
    const placedBefore = placedIds.filter((id) => {
      const placed = canvas.sticky(id);
      return placed?.blockId === block.blockId && placed.index < slot;
    }).length;
    const count = rest.stickiesIn(block.blockId).length;
    return { blockId: block.blockId, index: Math.min(count, slot - placedBefore), slot, block };
  }
}
