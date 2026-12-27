import type { ModuleDeclaration } from "didi";
import DraggingModule from "diagram-js/lib/features/dragging";
import { mapProjectionModule } from "../modeling/index.js";
import MapResizeHandles from "./MapResizeHandles.js";

/**
 * Plot edge/corner handles to resize the map by dragging (Modeler only). Needs the
 * `wardleyModeling` service, i.e. load it together with `wardleyModelingModule`.
 */
export const mapResizeModule: ModuleDeclaration = {
  __depends__: [DraggingModule, mapProjectionModule],
  __init__: ["mapResizeHandles"],
  mapResizeHandles: ["type", MapResizeHandles],
};

export { default as MapResizeHandles } from "./MapResizeHandles.js";
export { default as ResizeAwareAutoScroll } from "./ResizeAwareAutoScroll.js";
