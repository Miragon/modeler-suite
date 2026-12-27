import type { ModuleDeclaration } from "didi";
import ConnectLabelEditor from "./ConnectLabelEditor.js";
import LabelEditing from "./LabelEditing.js";

export const labelEditingModule: ModuleDeclaration = {
  __init__: ["labelEditing", "c4ConnectLabelEditor"],
  labelEditing: ["type", LabelEditing],
  c4ConnectLabelEditor: ["type", ConnectLabelEditor],
};

export { default as LabelEditing, type OpenLabelEdit } from "./LabelEditing.js";
export type { LabelField, LabelTarget } from "./LabelFields.js";
export { editAtField, type FieldEdit } from "./fieldRefusal.js";
export { ReadOnlyReason } from "./readOnlyReason.js";
