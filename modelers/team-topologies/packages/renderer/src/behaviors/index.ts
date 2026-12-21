import type { ModuleDeclaration } from "didi";
import TtFlatModelBehavior from "./TtFlatModelBehavior.js";
import TtAssociationBehavior from "./TtAssociationBehavior.js";

/** The model stays flat, and an annotation's one connector cropped. */
export const ttBehaviorsModule: ModuleDeclaration = {
  __init__: ["ttFlatModelBehavior", "ttAssociationBehavior"],
  ttFlatModelBehavior: ["type", TtFlatModelBehavior],
  ttAssociationBehavior: ["type", TtAssociationBehavior],
};

export { default as TtFlatModelBehavior } from "./TtFlatModelBehavior.js";
export { default as TtAssociationBehavior } from "./TtAssociationBehavior.js";
