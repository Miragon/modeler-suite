import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import {
  BLOCK_IDS,
  BusinessModelCanvas,
  neighbourBlock,
  stickyRectAt,
  type StickyColumns,
  type BlockId,
  type Direction,
  type Point,
  type Note,
  type NotesScope,
  type Sticky,
} from "@miragon/business-model-canvas-schema-model";
import { NO_DOCUMENT, RootDocument } from "../model/index.js";
import type { StickyShape } from "../model/index.js";
import { StickyPlacement } from "./placement.js";
import UpdateDocumentHandler from "./UpdateDocumentHandler.js";

const UPDATE_DOCUMENT = "canvas.updateDocument";

/** A place in a block, for a sticky that goes there whatever the pointer hovers. */
export interface StickySlot {
  blockId: BlockId;
  index: number;
}

export type MoveDirection = Direction;

/** The notation's edits: each one document update through the command stack, so undoable (L3). */
export default class CanvasModeling {
  static $inject = ["commandStack", "elementRegistry"];

  constructor(
    private readonly commandStack: CommandStack,
    private readonly elementRegistry: ElementRegistry,
  ) {
    commandStack.registerHandler(UPDATE_DOCUMENT, UpdateDocumentHandler);
  }

  /** The canvas as the root holds it now. */
  canvas(): BusinessModelCanvas {
    return BusinessModelCanvas.of(new RootDocument(this.elementRegistry).read() ?? NO_DOCUMENT);
  }

  /** A sticky the canvas created: into the slot, or the block under the point. */
  addSticky(shape: StickyShape, at: Point | StickySlot): void {
    const canvas = this.canvas();
    const { blockId, index } =
      "blockId" in at ? at : new StickyPlacement(canvas).at([shape.id], at);
    const sticky: Sticky = { ...shape.sticky, id: shape.id };
    this.#update(canvas, canvas.withStickyInserted(blockId, index, sticky));
  }

  /** The dropped stickies, in the canvas's order, into the slot under `point`. */
  placeStickies(ids: readonly string[], point: Point): void {
    const canvas = this.canvas();
    const inCanvasOrder = [...ids].sort(
      (first, second) => this.#canvasOrder(canvas, first) - this.#canvasOrder(canvas, second),
    );
    const { blockId, index } = new StickyPlacement(canvas).at(inCanvasOrder, point);
    const stickies = inCanvasOrder.flatMap((id) => canvas.sticky(id)?.sticky ?? []);
    const next = stickies.reduce(
      (current, sticky, offset) => current.withStickyInserted(blockId, index + offset, sticky),
      inCanvasOrder.reduce((current, id) => current.withoutSticky(id), canvas),
    );
    this.#update(canvas, next);
  }

  removeSticky(id: string): void {
    const canvas = this.canvas();
    if (!canvas.sticky(id)) return;
    this.#update(canvas, canvas.withoutSticky(id));
  }

  setText(id: string, text: string): void {
    const canvas = this.canvas();
    const placed = canvas.sticky(id);
    if (!placed || placed.sticky.text === text) return;
    this.#update(canvas, canvas.withStickyText(id, text));
  }

  /** The sticky's tape: a palette name or a colour of the person's own, none when undefined. */
  setColor(id: string, color: string | undefined): void {
    const canvas = this.canvas();
    const placed = canvas.sticky(id);
    if (!placed || placed.sticky.color === color) return;
    this.#update(canvas, canvas.withStickyColor(id, color));
  }

  /** Alt+arrow, as the canvas shows the blocks: at a block's edge into the block beside it. */
  moveByKey(id: string, direction: MoveDirection): void {
    const canvas = this.canvas();
    const placed = canvas.sticky(id);
    if (!placed) return;
    const count = canvas.stickiesIn(placed.blockId).length;
    const index = placed.index + (direction === "up" ? -1 : 1);
    if ((direction === "up" || direction === "down") && index >= 0 && index < count) {
      this.#update(canvas, canvas.withStickyMoved(id, placed.blockId, index));
      return;
    }
    const layout = canvas.layout();
    const block = layout.blocks.find((candidate) => candidate.blockId === placed.blockId);
    if (!block) return;
    const rect = stickyRectAt(block, placed.index);
    const centre = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    const target = neighbourBlock(layout, placed.blockId, centre, direction);
    if (!target) return;
    const targetIndex = direction === "down" ? 0 : Number.MAX_SAFE_INTEGER;
    this.#update(canvas, canvas.withStickyMoved(id, target.blockId, targetIndex));
  }

  title(): string | undefined {
    return this.canvas().title();
  }

  stickyColumns(): StickyColumns {
    return this.canvas().columns();
  }

  setStickyColumns(columns: StickyColumns): void {
    const canvas = this.canvas();
    if (columns !== canvas.columns()) this.#update(canvas, canvas.withColumns(columns));
  }

  /** A blank title removes the field. */
  setTitle(title: string): void {
    const canvas = this.canvas();
    const next = canvas.withTitle(title);
    if (next.title() !== canvas.title()) this.#update(canvas, next);
  }

  /** The notes of one place, in one undo step. */
  setNotes(scope: NotesScope, notes: readonly Note[]): void {
    const canvas = this.canvas();
    const next = canvas.withNotesAt(scope, notes);
    if (JSON.stringify(next.document) !== JSON.stringify(canvas.document)) {
      this.#update(canvas, next);
    }
  }

  #update(current: BusinessModelCanvas, next: BusinessModelCanvas): void {
    if (next.document === current.document) return;
    this.commandStack.execute(UPDATE_DOCUMENT, { document: next.document });
  }

  /** Block by block in the canvas's order, then by the sticky's place in its block. */
  #canvasOrder(canvas: BusinessModelCanvas, id: string): number {
    const placed = canvas.sticky(id);
    return placed ? BLOCK_IDS.indexOf(placed.blockId) * 10_000 + placed.index : 0;
  }
}
