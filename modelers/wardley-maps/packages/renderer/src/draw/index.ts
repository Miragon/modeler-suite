import type { ModuleDeclaration } from "didi";
import EvolutionGrid from "./EvolutionGrid.js";
import WardleyRenderer from "./WardleyRenderer.js";

/** Axis background + single pixel<->normalized math (P7). */
export const evolutionGridModule: ModuleDeclaration = {
  evolutionGrid: ["type", EvolutionGrid],
};

/** SVG rendering of all Wardley types (BaseRenderer subclass, priority 1500). */
export const wardleyDrawModule: ModuleDeclaration = {
  __init__: ["wardleyRenderer"],
  wardleyRenderer: ["type", WardleyRenderer],
};

export { default as EvolutionGrid } from "./EvolutionGrid.js";
export { default as WardleyRenderer } from "./WardleyRenderer.js";
export { LABEL_HANDLE_CLASS, LABEL_ROLE_ATTRIBUTE, MOVEMENT_CLASS } from "./ComponentDrawing.js";
export { ShapeLabels, type LabelPlacement, type LineGrowth } from "./label-layout.js";
export {
  NoteBox,
  NOTE_COLORS,
  COLORS,
  NODE_SIZE,
  PIPELINE_HEIGHT,
  EXPLORE_MARKERS,
  LINK_BADGE_CLASS,
  PLOT,
  FONT,
  NOTE_LINE_HEIGHT,
} from "./styles.js";
export { CHROME_ICONS } from "./lucide.js";
export type { LucideIconName } from "./lucide.js";
export { PaletteIcon, PALETTE_ICONS } from "./palette-icons.js";
