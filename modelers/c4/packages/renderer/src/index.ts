import "./assets/c4.css";

export {
  BaseViewer,
  CONTAINER_CLASS,
  type DiagramOptions,
  type ImportOptions,
  type ImportOutcome,
} from "./viewer/index.js";
export { Viewer } from "./viewer/index.js";
export { NavigatedViewer } from "./viewer/index.js";
export { Modeler } from "./viewer/index.js";
export {
  createCollaborativeModeler,
  createCollaborativeViewer,
  type C4ViewState,
  type CollaborativeDiagram,
  type CollaborativeOptions,
  type DiagramElementsSurface,
} from "./collaborative/index.js";
export { THEMES } from "./theme/index.js";
export { createC4Engine, type C4Engine } from "./engine/index.js";
export { DocumentStore, INITIAL_VIEW, hashText, type DocumentState } from "./document/index.js";
export {
  C4HistoryMismatchError,
  C4Modeling,
  C4UnsupportedOperationError,
  DOCUMENT_CHANGE,
  EDIT_NOTICE_TEXTS,
  READ_ONLY_MESSAGE,
  deleteDoneText,
  type C4ModelingConfig,
  type DocumentChangeContext,
} from "./modeling/index.js";
export { Reconciler } from "./reconcile/index.js";
export { boundaryCanvasId, relationshipCanvasId } from "./model/index.js";
export { DRAFT_AUTO_LAYOUT, SceneService } from "./scene/index.js";
export { ViewService } from "./views/index.js";
export {
  c4ReferenceOf,
  isBoundaryShape,
  isElementShape,
  isRelationshipConnection,
  type C4BoundaryShape,
  type C4Connection,
  type C4ElementReference,
  type C4ElementShape,
  type C4PreviewReference,
  type C4Reference,
  type C4RelationshipReference,
  type C4Shape,
  type LegendRow,
  type Scene,
  type SceneBoundary,
  type SceneElement,
  type SceneGroup,
  type SceneRelationship,
} from "./model/index.js";
export {
  C4_SERVICES,
  DELETE_DONE_EVENT,
  EDIT_NOTICE_EVENT,
  EDIT_REFUSED_EVENT,
  LAYOUT_APPLIED_EVENT,
  TEXT_REBASED_EVENT,
  VIEW_CHANGED_EVENT,
  type C4DiagramExtras,
  type CanvasNotice,
  type C4ElementFactory,
  type C4ModelingMethods,
  type C4SceneService,
  type C4Views,
  type DeleteDoneEvent,
  type DeletedItems,
  type EditNoticeEvent,
  type EditRefusedEvent,
  type LayoutAppliedEvent,
  type RefusalLevel,
  type ViewChangeCause,
  type ViewChangedEvent,
} from "./model/index.js";
export { Gestures, type GestureListener } from "./gestures/index.js";
export { ContentBounds, saveSVG } from "./io/index.js";
export { ROOT_ID, refusalLevel, type Bounds } from "./model/index.js";
export { LabelEditing, type OpenLabelEdit } from "./label-editing/index.js";
export { ReadOnly, READ_ONLY_CHANGED_EVENT } from "./read-only/index.js";
export {
  COLORS,
  DRILL_CLASS,
  FONT,
  PREVIEW_SIZE,
  ROLE_LIGHT,
  TEXT_RELAYOUT_EVENT,
  boundaryPreviewSvg,
  fontsReady,
  groupPreviewSvg,
  relationshipPreviewSvg,
  shapePreviewSvg,
} from "./draw/index.js";
export { legendPreview, legendRows, renderLegend } from "./legend/index.js";
export {
  PARENT_VIEW_KEY,
  SHORTCUTS_KEY,
  STRUCTURIZR_EXPORT_LABEL,
  TEXT_EXPORT_LABEL,
  VIEWS_KEY,
  c4Menu,
  c4ModelMenu,
  diagramMenu,
  type C4MenuActions,
  type C4MenuModeler,
  type DiagramExport,
  type DiagramMenu,
  type DiagramMenuAction,
  type DiagramMenuActions,
  type DiagramMenuDialog,
  type DiagramMenuEntry,
  type DiagramMenuIcon,
  SMART_DELETE_ROW,
  c4Shortcuts,
  diagramShortcuts,
  type C4ShortcutsOptions,
  type DiagramShortcutsOptions,
  type ShortcutGroup,
  type ShortcutHost,
  type ShortcutKeyNames,
  type ShortcutPlatform,
  type ShortcutRow,
  type ShortcutsChrome,
  createShortcutsDialog,
  BREADCRUMB_FIT_GAP,
  insetsClearOfBreadcrumb,
  type FitInsets,
  connectLegend,
  type LegendBinding,
  type ShortcutsDialog,
  type ShortcutsDialogChrome,
  type ShortcutsDialogOptions,
  type ShownShortcutsDialog,
} from "./menu/index.js";
export {
  mountInspector,
  type InspectorHandle,
  type InspectorOptions,
  type InspectorSlot,
} from "./inspector/index.js";
export {
  ADD_ELEMENT_TITLE,
  C4Dialogs,
  NO_CONFIRMATION_MESSAGE,
  VIEWS_DIALOG_TITLE,
  VIEW_SETTINGS_TITLE,
  WORKSPACE_SETTINGS_TITLE,
  addableElements,
  confirmDestructive,
  connectDialogs,
  ModelDeletion,
  navigationModule,
  type C4DialogModeler,
  type ConfirmRequest,
  type DeleteImpact,
  type DeleteImpactInput,
  type DeleteQuestion,
  type DeleteSelection,
  type DialogChrome,
  type DialogOptions,
  type DialogTarget,
  type OpenDialog,
  type OpenedDialog,
  VIEW_TYPE_LABELS,
} from "./navigation/index.js";
export {
  editAtField,
  type FieldEdit,
  type LabelField,
  type LabelTarget,
} from "./label-editing/index.js";
