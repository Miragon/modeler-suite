import type { ModuleDeclaration } from "didi";
import { C4Layouter } from "../geometry/index.js";
import Reconciler from "./Reconciler.js";

export const reconcileModule: ModuleDeclaration = {
  c4Layouter: ["type", C4Layouter],
  c4Reconciler: ["type", Reconciler],
};

export { default as Reconciler } from "./Reconciler.js";
