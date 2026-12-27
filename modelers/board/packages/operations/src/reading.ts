/**
 * The `./reading` entry: a board's graph, its derived view and its outline, on the kit and the
 * schema model, which reads the text. Whoever only lists boards loads neither the engine nor zod
 * with it: the modeler's .dependency-cruiser.cjs holds that.
 */
export { BoardOverview } from "./reading/derive.js";
export { BoardSource } from "./reading/extract.js";
export type { ModelFile, ModelFiles } from "./reading/index.js";
export { BoardOutline } from "./reading/outline.js";
