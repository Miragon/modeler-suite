import type { ModuleDeclaration } from "didi";
import PaletteModule from "diagram-js/lib/features/palette";
import CreateModule from "diagram-js/lib/features/create";
import LassoToolModule from "diagram-js/lib/features/lasso-tool";
import TtPaletteProvider from "./TtPaletteProvider.js";
import TtPaletteToolbar from "./TtPaletteToolbar.js";
import { hoverTooltipTeardownModule, PaletteTooltip } from "@miragon/modeler-diagram-js";

/** The palette, its toolbar for a host without the shell, and a tooltip the shell overrides again. */
export const ttPaletteModule: ModuleDeclaration = {
  __depends__: [PaletteModule, hoverTooltipTeardownModule, CreateModule, LassoToolModule],
  __init__: ["ttPaletteProvider", "ttPaletteToolbar", "paletteTooltip"],
  ttPaletteProvider: ["type", TtPaletteProvider],
  ttPaletteToolbar: ["type", TtPaletteToolbar],
  paletteTooltip: ["type", PaletteTooltip],
};

export { default as TtPaletteProvider } from "./TtPaletteProvider.js";
export type { Point, TtPaletteConfig } from "./TtPaletteProvider.js";
