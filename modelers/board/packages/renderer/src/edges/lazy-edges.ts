import { lazy } from "react";

/** each edge type a chunk of its own, loaded the first time the board draws one */
export const ArrowEdge = lazy(() =>
  import("./arrow-edge.js").then((module) => ({ default: module.ArrowEdge })),
);
export const DerivedEdge = lazy(() =>
  import("./derived-edge.js").then((module) => ({ default: module.DerivedEdge })),
);
