// "@miragon/modeler-shell/orca/webview": an Orca custom editor frame.
export {
  connectOrcaAppearance,
  connectOrcaDocumentSync,
  mountOrcaShell,
  openExternal,
  orcaEditorHost,
  saveExport,
} from "./orca/webview/index.js";
export type {
  OrcaDisposable,
  OrcaDocumentSession,
  OrcaDocumentSync,
  OrcaDocumentSyncOptions,
  OrcaEditorApi,
  OrcaEditorHostOptions,
  OrcaExportFile,
  OrcaSaveAsRequest,
  OrcaSaveAsResult,
  OrcaSessionOptions,
  OrcaShellOptions,
  OrcaTextMerge,
  OrcaTheme,
} from "./orca/webview/index.js";
