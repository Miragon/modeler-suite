import type { ModuleDeclaration } from "didi";
import { schemaModelNotation } from "../model/index.js";
import SceneService from "./SceneService.js";

export const sceneModule: ModuleDeclaration = {
  c4Notation: ["value", schemaModelNotation],
  c4Scene: ["type", SceneService],
};

export { default as SceneService } from "./SceneService.js";
export { SceneBuild, DRAFT_AUTO_LAYOUT } from "./build.js";
