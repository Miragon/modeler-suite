export type {
  OrcaDisposable,
  OrcaDocumentSession,
  OrcaEditorApi,
  OrcaSaveAsRequest,
  OrcaSaveAsResult,
  OrcaSessionOptions,
  OrcaTextMerge,
  OrcaTheme,
} from "./api.js";
export type { OrcaShellOptions } from "./orca-mount.js";
export { connectOrcaAppearance, mountOrcaShell } from "./orca-mount.js";
export type { OrcaDocumentSync, OrcaDocumentSyncOptions } from "./orca-document-sync.js";
export { connectOrcaDocumentSync } from "./orca-document-sync.js";
export type { OrcaExportFile } from "./save-export.js";
export { openExternal, saveExport } from "./save-export.js";
export type { OrcaEditorHostOptions } from "./editor-host.js";
export { orcaEditorHost } from "./editor-host.js";
