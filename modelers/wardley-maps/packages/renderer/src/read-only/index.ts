import type { ModuleDeclaration } from "didi";
import WardleyReadOnly from "./WardleyReadOnly.js";

/** The edit lock of a canvas that shows a map the host cannot save (guide §13.5) or explore mode. */
export const readOnlyModule: ModuleDeclaration = {
  __init__: ["wardleyReadOnly"],
  wardleyReadOnly: ["type", WardleyReadOnly],
};

export { default as WardleyReadOnly, READ_ONLY_CHANGED } from "./WardleyReadOnly.js";
export type {
  WardleyLockReason,
  WardleyReadOnlyChangedEvent,
  WardleyReadOnlyOptions,
} from "./WardleyReadOnly.js";
