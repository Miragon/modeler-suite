import type { ModuleDeclaration } from "didi";
import CroppingConnectionDocking from "diagram-js/lib/layout/CroppingConnectionDocking";
import TtLabelFontRedraw from "./TtLabelFontRedraw.js";
import TeamTopologiesRenderer from "./TeamTopologiesRenderer.js";

/**
 * SVG rendering of all Team Topologies element types (BaseRenderer, priority
 * 1500), plus the docking that crops annotation connectors to the outlines of
 * the shapes they join, and the redraw that wraps the labels again once a font
 * has loaded.
 */
export const ttDrawModule: ModuleDeclaration = {
  __init__: ["ttRenderer", "ttLabelFontRedraw"],
  ttRenderer: ["type", TeamTopologiesRenderer],
  ttLabelFontRedraw: ["type", TtLabelFontRedraw],
  connectionDocking: ["type", CroppingConnectionDocking],
};

export { default as TeamTopologiesRenderer } from "./TeamTopologiesRenderer.js";
