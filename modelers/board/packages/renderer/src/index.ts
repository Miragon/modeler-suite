import "./assets/board.css";

export {
  ARM_MARGIN,
  ARM_ZOOM_TOLERANCE,
  armViewport,
  cubicBezier,
  DEFAULT_RULES,
  parseDuration,
  parseEase,
  resolveRules,
  sameViewport,
  targetZoom,
  viewportBetween,
  wheelChangesZoom,
  type ArmPlacement,
  type ArmRuleSet,
} from "./arming/arm-rules.js";
export {
  ARM_RETURNS,
  ARM_ZOOMS,
  ARMED_ZOOMS,
  type ArmAnchor,
  type ArmedZoom,
  type ArmReturn,
  type ArmZoom,
  type Viewport,
} from "./arming/types.js";
export {
  ASSET_FOLDER,
  assetPath,
  changedLines,
  checkImage,
  fitImage,
  formatBytes,
  IMAGE_ACCEPT,
  IMAGE_BOX,
  IMAGE_LIMIT_BYTES,
  IMAGE_TYPE_NAMES,
  IMAGE_TYPES,
  imageType,
  NOTE_COLORS,
  noteColor,
  sideOf,
  takenIn,
  type ImageCheck,
  type ImageFile,
  type ImageNames,
  type LineChange,
  type NoteColor,
} from "./store/actions.js";
export {
  BOARD_AMEND,
  BOARD_LOCAL,
  BoardStore,
  createBoardDoc,
  newId,
  type BoardTx,
  type Geometry,
  type NewNode,
  type Patch,
} from "./store/board-store.js";
export { BoardLayout, nearestSide, type ArrowEnd, type Regroup } from "./store/board-layout.js";
export { ELEMENTS_KEY, META_KEY, readSnapshot, reconcileSnapshot } from "./store/document.js";
export {
  NOTATION,
  type BoardElementsSurface,
  type BoardHandle,
  type BoardModelerOptions,
  type CollaborativeBoard,
} from "./collaborative/api.js";
export { createCollaborativeModeler } from "./collaborative/collaborative.js";
export type {
  BoardCanvasPresence,
  BoardHost,
  BoardImages,
  BoardModels,
  BoardPeer,
  BoardPresence,
  BoardPresenceUser,
  BoardReference,
  BoardReferences,
  EmbeddedEditor,
  EmbeddedEditorContext,
  ModelDescription,
} from "./host/types.js";
