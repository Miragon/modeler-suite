import type { ModuleDeclaration } from "didi";
import CanvasLayouts from "./CanvasLayouts.js";
import ElementFactory from "./ElementFactory.js";
import StickyFactory from "./StickyFactory.js";

export const modelModule: ModuleDeclaration = {
  canvasLayouts: ["type", CanvasLayouts],
  elementFactory: ["type", ElementFactory],
  stickyFactory: ["type", StickyFactory],
};

export { default as StickyFactory } from "./StickyFactory.js";
export { isStickyShape, type StickyShape } from "./di-types.js";
export { NO_DOCUMENT, RootDocument } from "./documentOf.js";
export type { default as CanvasLayouts } from "./CanvasLayouts.js";
export { ROOT_ID, type Bounds, type RootBusinessObject } from "./root.js";
