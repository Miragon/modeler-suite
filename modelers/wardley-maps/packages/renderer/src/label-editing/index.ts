import type { ModuleDeclaration } from "didi";
import WardleyLabelEditing from "./WardleyLabelEditing.js";

/** Custom inline label editing (HTML overlay). */
export const labelEditingModule: ModuleDeclaration = {
  __init__: ["wardleyLabelEditing"],
  wardleyLabelEditing: ["type", WardleyLabelEditing],
};

export { default as WardleyLabelEditing } from "./WardleyLabelEditing.js";
export { FieldErrorCaption, FIELD_TO_CAPTION_GAP } from "./fieldError.js";
export type { FieldSelection } from "./WardleyLabelEditing.js";
export { isImeCompositionKey } from "@miragon/modeler-diagram-js";
