import type { BlockId } from "./blocks.js";
import type { Sticky } from "./types.js";

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What the layout reads of a canvas: how wide its top row is and the stickies of each block. */
export interface CanvasContent {
  columns(): number;
  stickiesIn(blockId: BlockId): readonly Sticky[];
}

export const STICKY_SIZE = { width: 152, height: 92 } as const;
export const STICKY_GAP = 12;
/** The block's surface sits 6 inside its cell (the gap between blocks), its stickies 12 further in. */
export const BLOCK_PADDING = 18;
export const BLOCK_HEADING_HEIGHT = 44;
const HEADER_BAND_HEIGHT = 56;
const FOOTER_HEIGHT = 40;

/** Room for two rows of stickies in every block before it grows: enough for most canvases. */
const TWO_ROWS = BLOCK_HEADING_HEIGHT + 2 * (STICKY_SIZE.height + STICKY_GAP) + BLOCK_PADDING;

export interface BlockLayout {
  readonly blockId: BlockId;
  readonly rect: Rect;
  readonly columns: number;
  /** The top left corner of the first sticky. */
  readonly stickyOrigin: Point;
}

export interface CanvasLayout {
  readonly bounds: Rect;
  /** The five blocks of the top row, without header and bottom row. */
  readonly topRow: Rect;
  readonly header: Rect;
  readonly footer: Rect;
  readonly blocks: readonly BlockLayout[];
  readonly stickies: ReadonlyMap<string, Rect>;
}

type Column =
  | { readonly kind: "full"; readonly blockId: BlockId }
  | { readonly kind: "stacked"; readonly upper: BlockId; readonly lower: BlockId };

const TOP_COLUMNS: readonly Column[] = [
  { kind: "full", blockId: "key-partners" },
  { kind: "stacked", upper: "key-activities", lower: "key-resources" },
  { kind: "full", blockId: "value-propositions" },
  { kind: "stacked", upper: "customer-relationships", lower: "channels" },
  { kind: "full", blockId: "customer-segments" },
];

const BOTTOM_BLOCKS: readonly BlockId[] = ["cost-structure", "revenue-streams"];

export function stickyRectAt(block: BlockLayout, index: number): Rect {
  const column = index % block.columns;
  const row = Math.floor(index / block.columns);
  return {
    x: block.stickyOrigin.x + column * (STICKY_SIZE.width + STICKY_GAP),
    y: block.stickyOrigin.y + row * (STICKY_SIZE.height + STICKY_GAP),
    width: STICKY_SIZE.width,
    height: STICKY_SIZE.height,
  };
}

/**
 * Lays a canvas out: where every block and sticky sits.
 */
export class CanvasLayoutBuilder {
  readonly #canvas: CanvasContent;

  constructor(canvas: CanvasContent) {
    this.#canvas = canvas;
  }

  /** An overflowing block grows its whole row, and a stacked column's halves grow together. */
  build(): CanvasLayout {
    const canvas = this.#canvas;
    const columnWidth = CanvasLayoutBuilder.#columnWidthFor(canvas.columns());
    const canvasWidth = 5 * columnWidth;
    const halfWidth = canvasWidth / 2;
    const topHeight = Math.max(
      2 * TWO_ROWS,
      ...TOP_COLUMNS.map((column) =>
        column.kind === "full"
          ? this.#neededHeight(column.blockId, columnWidth)
          : 2 *
            Math.max(
              this.#neededHeight(column.upper, columnWidth),
              this.#neededHeight(column.lower, columnWidth),
            ),
      ),
    );
    const bottomHeight = Math.max(
      TWO_ROWS,
      ...BOTTOM_BLOCKS.map((blockId) => this.#neededHeight(blockId, halfWidth)),
    );
    const top = HEADER_BAND_HEIGHT;
    const bottom = top + topHeight;
    const footerTop = bottom + bottomHeight;

    const blocks: BlockLayout[] = [];
    TOP_COLUMNS.forEach((column, index) => {
      const x = index * columnWidth;
      if (column.kind === "full") {
        blocks.push(
          CanvasLayoutBuilder.#blockLayout(column.blockId, {
            x,
            y: top,
            width: columnWidth,
            height: topHeight,
          }),
        );
        return;
      }
      const half = topHeight / 2;
      blocks.push(
        CanvasLayoutBuilder.#blockLayout(column.upper, {
          x,
          y: top,
          width: columnWidth,
          height: half,
        }),
        CanvasLayoutBuilder.#blockLayout(column.lower, {
          x,
          y: top + half,
          width: columnWidth,
          height: half,
        }),
      );
    });
    BOTTOM_BLOCKS.forEach((blockId, index) => {
      blocks.push(
        CanvasLayoutBuilder.#blockLayout(blockId, {
          x: index * halfWidth,
          y: bottom,
          width: halfWidth,
          height: bottomHeight,
        }),
      );
    });

    const stickies = new Map<string, Rect>();
    for (const block of blocks) {
      canvas.stickiesIn(block.blockId).forEach((sticky, index) => {
        stickies.set(sticky.id, stickyRectAt(block, index));
      });
    }

    return {
      bounds: { x: 0, y: 0, width: canvasWidth, height: footerTop + FOOTER_HEIGHT },
      topRow: { x: 0, y: top, width: canvasWidth, height: topHeight },
      header: { x: 0, y: 0, width: canvasWidth, height: HEADER_BAND_HEIGHT },
      footer: { x: 0, y: footerTop, width: canvasWidth, height: FOOTER_HEIGHT },
      blocks,
      stickies,
    };
  }

  static #columnsFor(width: number): number {
    return Math.max(
      1,
      Math.floor((width - 2 * BLOCK_PADDING + STICKY_GAP) / (STICKY_SIZE.width + STICKY_GAP)),
    );
  }

  #neededHeight(blockId: BlockId, width: number): number {
    const rows = Math.ceil(
      this.#canvas.stickiesIn(blockId).length / CanvasLayoutBuilder.#columnsFor(width),
    );
    return BLOCK_HEADING_HEIGHT + rows * (STICKY_SIZE.height + STICKY_GAP) + BLOCK_PADDING;
  }

  /** Stickies fill a block from the top left under its heading, as on the poster. */
  static #stickyOrigin(rect: Rect): Point {
    return { x: rect.x + BLOCK_PADDING, y: rect.y + BLOCK_HEADING_HEIGHT };
  }

  static #blockLayout(blockId: BlockId, rect: Rect): BlockLayout {
    const columns = CanvasLayoutBuilder.#columnsFor(rect.width);
    return {
      blockId,
      rect,
      columns,
      stickyOrigin: CanvasLayoutBuilder.#stickyOrigin(rect),
    };
  }

  static #columnWidthFor(stickies: number): number {
    return stickies * STICKY_SIZE.width + (stickies - 1) * STICKY_GAP + 2 * BLOCK_PADDING;
  }
}

/** The block under the point, or the nearest one for a point outside the canvas. */
export function blockAt(layout: CanvasLayout, point: Point): BlockLayout {
  const distanceTo = ({ x, y, width, height }: Rect) =>
    Math.hypot(
      Math.max(x - point.x, 0, point.x - (x + width)),
      Math.max(y - point.y, 0, point.y - (y + height)),
    );
  let nearest = layout.blocks[0]!;
  let nearestDistance = Infinity;
  for (const block of layout.blocks) {
    const distance = distanceTo(block.rect);
    if (distance < nearestDistance) {
      nearest = block;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/** The index a sticky dropped at `point` takes among the block's `count` stickies. */
export function slotAt(block: BlockLayout, point: Point, count: number): number {
  const pitchX = STICKY_SIZE.width + STICKY_GAP;
  const pitchY = STICKY_SIZE.height + STICKY_GAP;
  const row = Math.max(0, Math.floor((point.y - block.stickyOrigin.y + STICKY_GAP / 2) / pitchY));
  const offsetX = (point.x - block.stickyOrigin.x) / pitchX;
  const column = Math.min(block.columns, Math.max(0, Math.round(offsetX)));
  return Math.min(count, row * block.columns + column);
}

export type Direction = "up" | "down" | "left" | "right";

/**
 * The block next to `from` as the canvas shows it, seen from `point` on it: left and right in the
 * band of the point's height, up and down in the band of its width.
 */
export function neighbourBlock(
  layout: CanvasLayout,
  from: BlockId,
  point: Point,
  direction: Direction,
): BlockLayout | undefined {
  const origin = layout.blocks.find((block) => block.blockId === from);
  if (!origin) return undefined;
  const horizontal = direction === "left" || direction === "right";
  const inBand = ({ rect }: BlockLayout) =>
    horizontal
      ? rect.y <= point.y && point.y <= rect.y + rect.height
      : rect.x <= point.x && point.x <= rect.x + rect.width;
  const gap = ({ rect }: BlockLayout) => {
    if (direction === "left") return origin.rect.x - (rect.x + rect.width);
    if (direction === "right") return rect.x - (origin.rect.x + origin.rect.width);
    if (direction === "up") return origin.rect.y - (rect.y + rect.height);
    return rect.y - (origin.rect.y + origin.rect.height);
  };
  return layout.blocks
    .filter((block) => block.blockId !== from && inBand(block) && gap(block) >= 0)
    .sort((first, second) => gap(first) - gap(second))[0];
}
