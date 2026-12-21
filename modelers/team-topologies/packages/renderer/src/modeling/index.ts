import type { ModuleDeclaration } from "didi";
import ModelingModule from "diagram-js/lib/features/modeling";
import TtModeling from "./TtModeling.js";
import TtLayouter from "./TtLayouter.js";

/** The modeling and its command handlers, after diagram-js's, so the `layouter` replaces its own. */
export const ttModelingModule: ModuleDeclaration = {
  __depends__: [ModelingModule],
  __init__: ["ttModeling"],
  ttModeling: ["type", TtModeling],
  layouter: ["type", TtLayouter],
};

export { default as TtModeling } from "./TtModeling.js";
export { default as TtLayouter } from "./TtLayouter.js";
