import type { ModuleDeclaration } from "didi";
import CroppingConnectionDocking from "diagram-js/lib/layout/CroppingConnectionDocking";
import VcModeling from "./VcModeling.js";
import VcLayouter from "./VcLayouter.js";
import VcConnectionTypeBehavior from "./VcConnectionTypeBehavior.js";
import VcHierarchyRelayoutBehavior from "./VcHierarchyRelayoutBehavior.js";

/** Domain changes and connection layout, with its own `layouter` and `connectionDocking`. */
export const vcModelingModule: ModuleDeclaration = {
  __init__: ["vcModeling", "vcConnectionTypeBehavior", "vcHierarchyRelayoutBehavior"],
  vcModeling: ["type", VcModeling],
  vcConnectionTypeBehavior: ["type", VcConnectionTypeBehavior],
  vcHierarchyRelayoutBehavior: ["type", VcHierarchyRelayoutBehavior],
  layouter: ["type", VcLayouter],
  connectionDocking: ["type", CroppingConnectionDocking],
};

export { default as VcModeling } from "./VcModeling.js";
export { default as VcLayouter } from "./VcLayouter.js";
export { default as VcConnectionTypeBehavior } from "./VcConnectionTypeBehavior.js";
export { TRUNK_CLEARANCE } from "./VcLayouter.js";
