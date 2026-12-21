export {
  PARENT_VIEW_KEY,
  SHORTCUTS_KEY,
  STRUCTURIZR_EXPORT_LABEL,
  TEXT_EXPORT_LABEL,
  VIEWS_KEY,
  c4Menu,
  c4ModelMenu,
  diagramMenu,
} from "./menu.js";
export type {
  C4MenuActions,
  C4MenuModeler,
  DiagramExport,
  DiagramMenu,
  DiagramMenuAction,
  DiagramMenuActions,
  DiagramMenuDialog,
  DiagramMenuEntry,
  DiagramMenuIcon,
} from "./menu.js";
export { SMART_DELETE_ROW, c4Shortcuts, diagramShortcuts } from "./shortcuts.js";
export type {
  C4ShortcutsOptions,
  DiagramShortcutsOptions,
  ShortcutGroup,
  ShortcutHost,
  ShortcutKeyNames,
  ShortcutPlatform,
  ShortcutRow,
  ShortcutsChrome,
} from "./shortcuts.js";
export { createShortcutsDialog } from "./ShortcutsDialog.js";
export {
  BREADCRUMB_FIT_GAP,
  insetsClearOfBreadcrumb,
  type FitInsets,
} from "./breadcrumbClearance.js";
export { connectLegend, type LegendBinding } from "./legendBinding.js";
export type {
  ShortcutsDialog,
  ShortcutsDialogChrome,
  ShortcutsDialogOptions,
  ShownShortcutsDialog,
} from "./ShortcutsDialog.js";

// The other parts the apps mount around the diagram, exported with the menu: the package index
// re-exports this module as a whole.
