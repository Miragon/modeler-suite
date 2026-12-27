import type { ModuleDeclaration } from "didi";
import TtElementFactory from "./TtElementFactory.js";

/** Element factory with Team Topologies defaults. */
export const ttModelModule: ModuleDeclaration = {
  ttElementFactory: ["type", TtElementFactory],
};

export { default as TtElementFactory } from "./TtElementFactory.js";
export {
  isTtAnnotation,
  isTtAssociation,
  isTtElement,
  isTtFlow,
  isTtInteraction,
  isTtTeam,
  type TtAnnotation,
  type TtAssociation,
  type TtElement,
  type TtFlow,
  type TtInteraction,
  type TtTeam,
} from "./di-types.js";
export { ROOT_ID, type ImportWarning, type RootBusinessObject } from "./root.js";
