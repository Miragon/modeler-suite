import type { ModuleDeclaration } from "didi";
import EventStormingRenderer from "./EventStormingRenderer.js";
import { eventStormingViewOptionsModule } from "../view-options/index.js";

/** SVG rendering of all Event Storming stickies (BaseRenderer subclass, priority 1500). */
export const eventStormingDrawModule: ModuleDeclaration = {
  // The renderer reads the caption toggle — carry the providing module along for consumers
  // that wire the draw module standalone (didi dedupes it against the Viewer's own entry).
  __depends__: [eventStormingViewOptionsModule],
  __init__: ["eventStormingRenderer"],
  eventStormingRenderer: ["type", EventStormingRenderer],
};

export { default as EventStormingRenderer } from "./EventStormingRenderer.js";
export { parseNoteMarkdown, serializeNoteMarkdown, plainNoteText } from "./note-markdown.js";
export { ArrowGeometry, DrawnShape } from "./extent.js";
export {
  STICKY_STYLES,
  COLORS,
  DRAWING_INK,
  NoteBox,
  NOTE_STYLE,
  NOTE_MIN_RESIZE,
} from "./styles.js";
export { ChromeIcon } from "./lucide.js";
export type { LucideIconName } from "./lucide.js";
export { PALETTE_ICONS, PaletteIcon } from "./palette-icons.js";
