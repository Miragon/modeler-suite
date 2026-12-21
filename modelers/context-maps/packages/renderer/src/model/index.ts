import type { ModuleDeclaration } from "didi";
import CroppingConnectionDocking from "diagram-js/lib/layout/CroppingConnectionDocking";
import CmElementFactory from "./CmElementFactory.js";
import CmDiagramElementFactory from "./CmDiagramElementFactory.js";

/** The layouter is bound in the modeling module: diagram-js's ModelingModule loads after this one. */
export const cmModelModule: ModuleDeclaration = {
  elementFactory: ["type", CmDiagramElementFactory],
  cmElementFactory: ["type", CmElementFactory],
  connectionDocking: ["type", CroppingConnectionDocking],
};

export { default as CmElementFactory } from "./CmElementFactory.js";
export { default as CmLayouter } from "./CmLayouter.js";
export {
  isCmContext,
  isCmElement,
  isCmRelationship,
  type CmContext,
  type CmElement,
  type CmRelationship,
} from "./di-types.js";
