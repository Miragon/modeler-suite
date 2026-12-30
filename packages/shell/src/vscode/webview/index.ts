export type { AppearanceListenerOptions } from "./vscode-appearance.js";
export { applyAppearance, connectAppearance, connectReducedMotion } from "./vscode-appearance.js";
export type { VsCodeShellOptions } from "./vscode-mount.js";
export { mountVsCodeShell } from "./vscode-mount.js";
export type {
  PersistViewOptions,
  PersistableView,
  ShellWebviewState,
  WebviewStateApi,
} from "./state.js";
export { SHELL_STATE_KEY, ShellStateStore } from "./state.js";
export type {
  DocumentImportContext,
  DocumentSync,
  DocumentSyncApi,
  DocumentSyncOptions,
} from "./vscode-document-sync.js";
export { connectDocumentSync } from "./vscode-document-sync.js";
export type { PresenceApi, VsCodePresence } from "./vscode-presence.js";
export { connectVsCodePresence } from "./vscode-presence.js";
export type { VsCodeEditorApi, VsCodeEditorHostOptions } from "./editor-host.js";
export { vsCodeEditorHost } from "./editor-host.js";
export { ExportedBlob } from "./exported-blob.js";
export type {
  AppearanceMessage,
  DocumentHostMessage,
  DocumentWebviewMessage,
  ProblemCounts,
  TypedMessage,
} from "../protocol.js";
export {
  APPEARANCE_MESSAGE_TYPE,
  PRESENCE_PEERS_MESSAGE_TYPE,
  PRESENCE_PUBLISH_MESSAGE_TYPE,
  isAppearanceMessage,
  isTypedMessage,
} from "../protocol.js";
