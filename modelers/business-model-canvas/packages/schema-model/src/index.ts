// The canvas and what it can do: read, lay out, change into a new canvas
export { BusinessModelCanvas, isEmptyBlock, type PlacedSticky } from "./canvas.js";
export type {
  Attribute,
  Block,
  CanvasDocument,
  JsonValue,
  Note,
  NotesScope,
  Sticky,
} from "./types.js";
export { FORMAT_VERSION } from "./types.js";

// The nine building blocks, the width of the top row and the ids a sticky can take
export { BLOCK_IDS, BLOCK_TITLES, METHOD_ORDER, blockIdOf, type BlockId } from "./blocks.js";
export { STICKY_COLUMNS, isStickyColumns, type StickyColumns } from "./columns.js";
export { StickyId } from "./ids.js";

export { validateDocument } from "./schema.js";

// The tape colours
export {
  TAPE_COLORS,
  colorName,
  contrastRatio,
  isKnownColor,
  readableTextColor,
  tapeColor,
  type TapeColor,
} from "./notation.js";

// Where every block and sticky sits, and where a drop lands
export {
  BLOCK_HEADING_HEIGHT,
  BLOCK_PADDING,
  STICKY_GAP,
  STICKY_SIZE,
  blockAt,
  neighbourBlock,
  slotAt,
  stickyRectAt,
  type BlockLayout,
  type CanvasLayout,
  type Direction,
  type Point,
  type Rect,
} from "./layout.js";
