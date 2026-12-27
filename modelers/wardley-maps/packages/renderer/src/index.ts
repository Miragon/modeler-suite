import "./assets/wardley.css";

export { Viewer } from "./viewer/Viewer.js";
export { NavigatedViewer } from "./viewer/NavigatedViewer.js";
export { Modeler } from "./viewer/Modeler.js";
export { WardleyBaseViewer } from "./viewer/WardleyBaseViewer.js";
export type {
  WardleyViewerOptions,
  EventCallback,
  MapSizeInfo,
  SetEvolutionLabelsOptions,
  SetMapSizeOptions,
  WardleyConfigChangedEvent,
} from "./viewer/WardleyBaseViewer.js";

export { wardleyModelModule, WardleyElementFactory } from "./elements/index.js";
export { evolutionConstraintModule } from "./evolution-constraint/index.js";
export {
  evolutionGridModule,
  EvolutionGrid,
  wardleyDrawModule,
  WardleyRenderer,
} from "./draw/index.js";
export { COLORS, PLOT } from "./draw/styles.js";

/* Miragon brand tokens (single source of truth for colour) — for consumers theming their own chrome. */
export { MIRAGON } from "./theme/index.js";
export {
  ioModule,
  WardleyImporter,
  WardleyExporter,
  WardleySourceOrder,
  saveSVG,
  exportBounds,
  ROOT_ID,
} from "./io/index.js";
export type { SvgBounds } from "./io/index.js";
export { wardleyModelingModule, WardleyModeling } from "./modeling/index.js";
export { wardleyLayoutModule, WardleyLayouter } from "./layout/index.js";
export type { DrawingGeometry, EvolveOptions, MapConfigUpdate } from "./modeling/index.js";
export { RESIZE_MAP, UPDATE_CONFIG } from "./modeling/index.js";
export { mapResizeModule, MapResizeHandles, ResizeAwareAutoScroll } from "./map-resize/index.js";
export { MapProjection } from "./modeling/index.js";
export { pipelineGroupModule, PipelineGroupBehavior } from "./pipeline/index.js";
export {
  linkEditingModule,
  WardleyLinkEditing,
  canHaveLink,
  linkOf,
} from "./link-editing/index.js";
export { wardleyLabelDragModule, WardleyLabelDragging } from "./label-drag/index.js";
export { readOnlyModule, WardleyReadOnly, READ_ONLY_CHANGED } from "./read-only/index.js";
export type {
  WardleyLockReason,
  WardleyReadOnlyChangedEvent,
  WardleyReadOnlyOptions,
} from "./read-only/index.js";
export {
  exploreModule,
  WardleyExplore,
  EXPLORE_CHANGED,
  EXPLORE_OVERLAY_TYPE,
} from "./explore/index.js";
export type {
  ExploreChangedEvent,
  ExploreCounts,
  ExploreDirection,
  ExploreNode,
  ExplorePhase,
} from "./explore/index.js";
export type { LabelRole } from "./label-drag/index.js";
export { canvasAccessibilityModule } from "./a11y/index.js";
export { wardleyLassoModule, WardleyLassoBehavior } from "./lasso/index.js";
export { wardleyOrderingModule, WardleyOrderingProvider } from "./ordering/index.js";
export { wardleyDrawToolModule, WardleyDrawTool } from "./draw-tool/index.js";
export { wardleyRulesModule, WardleyRules } from "./rules/index.js";
export { stageSnappingModule } from "./snapping/index.js";
export { PanConstraintModule, PanConstraint } from "./pan-constraint/index.js";
export { freeRectModule, FreeRect } from "./free-rect/index.js";
export type { FreeRectInsets } from "./free-rect/index.js";
export { wardleyPaletteModule } from "./palette/index.js";
export { wardleyContextPadModule } from "./context-pad/index.js";
export { labelEditingModule, WardleyLabelEditing } from "./label-editing/index.js";
export type {
  ActiveLabelEdit,
  ActivateOptions,
  FieldSelection,
  LabelDeduplicatedEvent,
} from "./label-editing/WardleyLabelEditing.js";
export { restoreEditorState, setAsideEditorState } from "./viewer/editor-state.js";
export {
  wardleyInteractionModule,
  WardleyInteraction,
  INTERACTION_CHANGED,
} from "./interaction/index.js";
export type { InteractionChangedEvent } from "./interaction/index.js";
export { WARDLEY_THEMES } from "./appearance/index.js";
export { createCollaborativeModeler, createCollaborativeViewer } from "./collaborative/index.js";
export type {
  CollaborativeWardleyModeler,
  CollaborativeWardleyOptions,
  WardleyElementsSurface,
} from "./collaborative/index.js";
export {
  EXPORT_LABELS,
  createAxisLabelsPopover,
  createMapDialog,
  createMapSizePopover,
  createTitleDialog,
  dialogButton,
  mapMenu,
  mapShortcuts,
} from "./map-menu/index.js";
export type {
  DialogChrome,
  MapDialog,
  MapDialogParts,
  MapShortcutOptions,
  TitleDialog,
  TitleDialogChrome,
  MapExport,
  MapExports,
  MapMenu,
  MapMenuAction,
  MapMenuActions,
  MapMenuCheckbox,
  MapMenuDialog,
  MapMenuEntry,
  MapMenuExplore,
  MapMenuIcon,
  PopoverChrome,
  PopoverHandle,
  ShortcutGroup,
  ShortcutKeyNames,
  ShortcutPlatform,
  ShortcutRow,
  ShortcutsChrome,
} from "./map-menu/index.js";
export type { EditorState, RestoreOptions } from "./viewer/editor-state.js";
export { wardleyKeyboardModule } from "./keyboard/index.js";
export type { WardleyKeyboardConfig } from "./keyboard/WardleyKeyboard.js";
export { wardleyEvolveModule, WardleyEvolveDragging } from "./evolve/index.js";
export {
  wardleyPopupModule,
  WardleyElementSettingsProvider,
  POPUP_PROVIDER_ID,
} from "./popup/index.js";
export { wardleyAppendModule, WardleyAppendBehavior } from "./append/index.js";
export { wardleyColorPickerModule, WardleyColorPicker } from "./color-picker/index.js";

// Note color palette (canonical source for consumers / the Wardley-mapping skill).
export { NOTE_COLORS } from "./draw/styles.js";

export { isWardleyShape, isWardleyConnection, isComponent, isPipeline } from "./model/di-types.js";
export type {
  WardleyShape,
  WardleyConnection,
  WardleyShapeType,
  WardleyConnectionType,
} from "./model/di-types.js";
export type { ImportWarning, RootBusinessObject } from "./io/index.js";
