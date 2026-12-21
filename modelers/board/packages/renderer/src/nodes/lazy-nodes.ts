import { lazy } from "react";

/** each node type a chunk of its own, loaded the first time the board draws one */
export const ModelNode = lazy(() =>
  import("./model-node.js").then((module) => ({ default: module.ModelNode })),
);
export const TextNode = lazy(() =>
  import("./text-node.js").then((module) => ({ default: module.TextNode })),
);
export const ImageNode = lazy(() =>
  import("./image-node.js").then((module) => ({ default: module.ImageNode })),
);
export const GroupNode = lazy(() =>
  import("./group-node.js").then((module) => ({ default: module.GroupNode })),
);
