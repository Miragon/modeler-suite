export {
  type CatalogNames,
  catalogText,
  LAYOUT_PROMISES,
  layoutModesText,
} from "./core/catalog.js";
export {
  type AcceptedCase,
  type ChangeReport,
  type EngineContext,
  type EngineOutput,
  EngineRefusal,
  type EngineReport,
  isEngineRefusal,
  type ModelEngine,
  type ModelLayoutMode,
  type ModelRefs,
  type OpCatalog,
  type OpSchema,
  type RefusalCategory,
  type RefusalDetails,
  type ToolWords,
} from "./core/contract.js";
export { droppedFields, type DroppedFields, droppedFieldsNote } from "./core/fields.js";
export {
  type AddressSpace,
  type At,
  closestIds,
  closestScored,
  DRY_RUN_IDS,
  type Named,
  oneOff,
  resolve,
  type Resolved,
  SEARCH_CELLS,
} from "./kit/address.js";
export { canonicalNote, isCanonical, lf } from "./kit/canonical.js";
export {
  NEAR,
  type Rect,
  Rectangle,
  RectIndex,
  type Side,
  SIDE_WORDS,
  type Size,
  SWEEP_TRIES,
  type SweepStride,
  TIDY_MOVES,
  type TidyMove,
  type TidyRules,
  walkApart,
  type Walked,
} from "./kit/geometry.js";
export { explicitIdProblem, freeId, idFromName, kebabOf, slugOf } from "./kit/ids.js";
export {
  connectPoints,
  croppedWaypoints,
  elementLineIntersection,
  getOrientation,
  midOf,
  type Outline,
  outlineOf,
  type Point,
  pointDistance,
  pointsOnLine,
  RectanglesRoute,
  roundPoint,
  type RouteEnds,
  withoutRedundantPoints,
} from "./kit/manhattan.js";
export {
  COORDINATE_KEYS,
  type OpGrammar,
  type OpSpec,
  type ParsedOp,
  parseOps,
} from "./kit/ops.js";
export {
  cut,
  folded,
  idList,
  joinWords,
  NAME_CAP,
  opAt,
  quoted,
  whole,
  WORD_CAP,
} from "./kit/report.js";
export { counted, type DerivedView } from "./reading/derive.js";
export { type ReadingFinding } from "./reading/findings.js";
export { type ModelEdge, type ModelGraph, type ModelNode } from "./reading/graph.js";
export {
  type BlockSpec,
  CUT_MARK,
  cutText,
  type DslLine,
  ELEMENT_TEXT_CAP,
  type GraphModel,
  idOf,
  type Item,
  ITEM_TEXT_CAP,
  type Link,
  type NotationOutline,
  str,
  titleOf,
} from "./reading/outline.js";
