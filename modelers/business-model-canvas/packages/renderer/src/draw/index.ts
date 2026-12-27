import type { ModuleDeclaration } from "didi";
import StickyRenderer from "./StickyRenderer.js";
import StickyTooltip from "./StickyTooltip.js";

export const drawModule: ModuleDeclaration = {
  __init__: ["stickyRenderer", "stickyTooltip"],
  stickyRenderer: ["type", StickyRenderer],
  stickyTooltip: ["type", StickyTooltip],
};

export { COLORS, FONT } from "./styles.js";
export {
  BLOCK_INSET,
  BLOCK_RADIUS,
  SHEET_MARGIN,
  SHEET_RADIUS,
  STICKY_SHADOW,
  STICKY_PADDING,
} from "./styles.js";
export { TextFitter } from "./text.js";
export { LucideIcon } from "./lucide.js";
export type { LucideIconName } from "./lucide.js";
export { NOTES_CARD_CLASS, NotesCard } from "./notesCard.js";
export { NOTE_DOT } from "./glyph.js";
export { ICONS } from "./icons.js";
