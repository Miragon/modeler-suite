import "./assets/context-maps.css";

export { CmBaseViewer, Modeler, NavigatedViewer, Viewer } from "./viewer/index.js";
export type { CmViewerOptions, EventCallback, FreeRectInsets } from "./viewer/index.js";

// The collaborative-modeler contract of @miragon/modeler-api (editor and viewer mounts)
export { createCollaborativeModeler, createCollaborativeViewer } from "./collaborative/index.js";
export type {
  CollaborativeContextMapsModeler,
  CollaborativeContextMapsOptions,
} from "./collaborative/index.js";

export { cmModelModule, CmElementFactory } from "./model/index.js";
export { cmDrawModule, ContextMapsRenderer } from "./draw/index.js";
export { ioModule, CmImporter, CmExporter, saveSVG, ROOT_ID } from "./io/index.js";
export { cmModelingModule, CmModeling } from "./modeling/index.js";
export { cmRulesModule, CmRules } from "./rules/index.js";
export { cmBehaviorsModule, CmFlatModelBehavior } from "./behaviors/index.js";
export { cmPaletteModule, CmPaletteProvider } from "./palette/index.js";
export type { CmPaletteConfig } from "./palette/index.js";
export { cmConnectHandlesModule, CmConnectHandles } from "./connect-handles/index.js";
export { cmContextPadModule, CmContextPadProvider } from "./context-pad/index.js";
export { cmLegendModule, CmLegend, legendGroups, renderLegend } from "./legend/index.js";
export type { LegendGroup, LegendRenderOptions, LegendRow, LegendTooltip } from "./legend/index.js";
export { cmHoverTooltipModule, CmHoverTooltip, hoverTipFor } from "./hover-tooltip/index.js";
export { cmLabelEditingModule, CmLabelEditing } from "./label-editing/index.js";
export { cmKeyboardModule, CmKeyboard } from "./keyboard/index.js";
export type { CmKeyboardConfig } from "./keyboard/index.js";
export {
  cmReadOnlyModule,
  CmReadOnly,
  READ_ONLY_CHANGED_EVENT,
  type CmReadOnlyOptions,
} from "./read-only/index.js";
export { cmZOrderModule, CmZOrder } from "./zorder/index.js";

// The map's part of a host's chrome: menu entries, the keyboard shortcuts and the title dialog
export {
  JSON_EXPORT_LABEL,
  contextMapMenu,
  contextMapShortcuts,
  createTitleDialog,
} from "./chrome/index.js";
export type {
  ChromeDialog,
  ContextMapShortcutOptions,
  DialogChrome,
  MapExport,
  MapExports,
  MapMenu,
  MapMenuAction,
  MapMenuActions,
  MapMenuDialog,
  MapMenuEntry,
  MapMenuIcon,
  MapTitle,
  ShortcutGroup,
  ShortcutKeyNames,
  ShortcutPlatform,
  ShortcutRow,
  ShortcutsChrome,
  TitleDialog,
  TitleDialogChrome,
} from "./chrome/index.js";

export { isCmElement, isCmContext, isCmRelationship } from "./model/index.js";
export type { CmElement, CmContext, CmRelationship } from "./model/index.js";
export type { ImportWarning, RootBusinessObject } from "./io/index.js";

// Palette glyphs, for a host's chrome.
export {
  contextIconSvg,
  relationshipIconSvg,
  roleChipSvg,
  subdomainIconSvg,
} from "./draw/index.js";

export { MIRAGON, CD_TOKENS } from "./theme/index.js";
// The modes the map can be drawn in: the contract's appearance.themes, read by both apps.
export { CONTEXT_MAPS_THEMES } from "./theme/index.js";
