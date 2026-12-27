import type { ModuleDeclaration } from "didi";
import ContextMapsRenderer from "./ContextMapsRenderer.js";

/** SVG rendering of all Context Maps element types (BaseRenderer, priority 1500). */
export const cmDrawModule: ModuleDeclaration = {
  __init__: ["cmRenderer"],
  cmRenderer: ["type", ContextMapsRenderer],
};

export { default as ContextMapsRenderer } from "./ContextMapsRenderer.js";
export { LucideIcon } from "./lucide.js";
export {
  contextIconSvg,
  relationshipIconSvg,
  roleChipSvg,
  subdomainIconSvg,
} from "./palette-icons.js";
export { ContextColours } from "./contextColours.js";
export { CONTEXT_NAME_TOP, CONTEXT_TEAM_RESERVE, FONT } from "./styles.js";
export { EndRoleChips } from "./endRoleChips.js";
export { ContentBounds } from "./contentBounds.js";
