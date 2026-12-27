import type { ModuleDeclaration } from "didi";
import CanvasDescription from "./CanvasDescription.js";

/** Names the canvas for assistive technology (role, role description, label). */
export const canvasAccessibilityModule: ModuleDeclaration = {
  __init__: ["wardleyCanvasDescription"],
  wardleyCanvasDescription: ["type", CanvasDescription],
};

export {
  focusCanvasWithoutRing,
  isKeyOnHiddenTarget,
  leaveKeysOnHiddenMenuToPage,
} from "@miragon/modeler-diagram-js";
export { AimedKey, InputModality } from "./canvasFocus.js";
