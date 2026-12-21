import type { ModuleDeclaration } from "didi";
import VcElementFactory from "./VcElementFactory.js";
import VcDiagramElementFactory from "./VcDiagramElementFactory.js";

/** Element creation from the schema model, and an elementFactory with random, probed ids. */
export const vcModelModule: ModuleDeclaration = {
  elementFactory: ["type", VcDiagramElementFactory],
  vcElementFactory: ["type", VcElementFactory],
};

export { default as VcElementFactory } from "./VcElementFactory.js";
export { default as VcDiagramElementFactory } from "./VcDiagramElementFactory.js";
export {
  isOrgUnit,
  isStep,
  isVcConnection,
  isVcElement,
  isVcShape,
  type VcConnection,
  type VcShape,
  type VcShapeType,
} from "./di-types.js";
