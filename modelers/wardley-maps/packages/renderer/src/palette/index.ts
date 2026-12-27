import type { ModuleDeclaration } from "didi";
import PaletteModule from "diagram-js/lib/features/palette";
import { PaletteTooltip, hoverTooltipTeardownModule } from "@miragon/modeler-diagram-js";
import WardleyPaletteProvider from "./WardleyPaletteProvider.js";
import WardleyPaletteToolbar from "./WardleyPaletteToolbar.js";
import WardleyPaletteReadOnly from "./WardleyPaletteReadOnly.js";

/**
 * Tool palette (drag-to-create, keyboard-operable toolbar). `paletteTooltip` overrides the
 * diagram-js service of that name; diagram-js's palette module is a dependency, so it loads first
 * even where a host lists it after this one, and cannot put its own tooltip back.
 */
export const wardleyPaletteModule: ModuleDeclaration = {
  __depends__: [PaletteModule, hoverTooltipTeardownModule],
  __init__: [
    "wardleyPaletteProvider",
    "wardleyPaletteToolbar",
    "wardleyPaletteReadOnly",
    "paletteTooltip",
  ],
  wardleyPaletteProvider: ["type", WardleyPaletteProvider],
  wardleyPaletteToolbar: ["type", WardleyPaletteToolbar],
  wardleyPaletteReadOnly: ["type", WardleyPaletteReadOnly],
  paletteTooltip: ["type", PaletteTooltip],
};

export { default as WardleyPaletteProvider, EXPLORE_ENTRY } from "./WardleyPaletteProvider.js";
export type { PaletteToolSpec } from "./WardleyPaletteProvider.js";
