import type { ModuleDeclaration } from "didi";
import CroppingConnectionDocking from "diagram-js/lib/layout/CroppingConnectionDocking";
import TtLabelFontRedraw from "./TtLabelFontRedraw.js";
import TeamTopologiesRenderer from "./TeamTopologiesRenderer.js";

/** The renderer, the docking of connectors and the redraw once a font has loaded. */
export const ttDrawModule: ModuleDeclaration = {
  __init__: ["ttRenderer", "ttLabelFontRedraw"],
  ttRenderer: ["type", TeamTopologiesRenderer],
  ttLabelFontRedraw: ["type", TtLabelFontRedraw],
  connectionDocking: ["type", CroppingConnectionDocking],
};

export { default as TeamTopologiesRenderer } from "./TeamTopologiesRenderer.js";
export {
  ICON_LINK,
  ICON_MESSAGE_SQUARE_PLUS,
  ICON_PENCIL,
  ICON_SQUARE_DASHED_MOUSE_POINTER,
  ICON_TRASH,
  ICON_X,
  IconMarkup,
} from "./icons.js";
export type { IconNode } from "./icons.js";
export { LabelPlacement, LINE_HEIGHT } from "./label-layout.js";
export { FONT } from "./styles.js";
export {
  annotationIconSvg,
  flowIconSvg,
  interactionIconSvg,
  teamIconSvg,
} from "./palette-icons.js";
