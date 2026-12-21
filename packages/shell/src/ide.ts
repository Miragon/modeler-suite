// "@miragon/modeler-shell/ide": one modeler editor for every IDE host (VS Code, Orca).
export { mountIdeEditor, withBeforeDestroy } from "./ide/index.js";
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
  IdeExportDefinition,
  IdeExportFile,
  IdeExportResult,
  IdeModelerOptions,
  IdeShellOptions,
} from "./ide/index.js";
