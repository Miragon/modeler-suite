// "@miragon/modeler-shell/ide": one modeler editor for every IDE host (VS Code, Orca).
export { attachIdePresence, mountIdeEditor, withBeforeDestroy } from "./ide/index.js";
export type {
  DocumentImportContext,
  IdeCollaborativeModeler,
  IdeDocument,
  IdeDocumentOptions,
  IdeEditorContext,
  IdeEditorDefinition,
  IdeEditorHandle,
  IdeEditorHost,
  IdeEditorState,
  IdeElementsSurface,
  IdeExportDefinition,
  IdeExportFile,
  IdeExportResult,
  IdeModelerOptions,
  IdePresence,
  IdeShellOptions,
} from "./ide/index.js";
