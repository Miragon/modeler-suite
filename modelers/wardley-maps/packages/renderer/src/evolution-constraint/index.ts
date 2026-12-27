import type { ModuleDeclaration } from "didi";
import ModelingModule from "diagram-js/lib/features/modeling";
import { evolutionGridModule } from "../draw/index.js";
import { wardleyLayoutModule } from "../layout/index.js";
import { wardleyModelingModule } from "../modeling/index.js";
import EvolutionConstraintBehavior from "./EvolutionConstraintBehavior.js";

/** Keeps normalized coordinates in sync with the geometry (editor-only). */
export const evolutionConstraintModule: ModuleDeclaration = {
  __init__: ["evolutionConstraintBehavior"],
  __depends__: [evolutionGridModule, wardleyLayoutModule, ModelingModule, wardleyModelingModule],
  evolutionConstraintBehavior: ["type", EvolutionConstraintBehavior],
};

export { MIN_EVOLVE_DELTA } from "./constants.js";
