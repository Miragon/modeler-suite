import type * as DesignIq from "../design-iq/design-iq-api.js";

export type { DesignIq };
export type { ModelerEditorPresenceOptions, PresenceBridge } from "./presence-bridge.js";
export {
  DESIGN_IQ_EXTENSION_ID,
  connectPresenceBridge,
  lookUpDesignIqPresence,
} from "./presence-bridge.js";
export type {
  ColorThemeLike,
  CustomEditorRegistrationOptions,
  CustomTextEditorProviderLike,
  DisposableLike,
  EditorWebviewPanelLike,
  ExtensionLike,
  FileUriLike,
  PositionLike,
  RangeLike,
  SaveDialogOptionsLike,
  TextDocumentChangeEventLike,
  TextDocumentLike,
  UriLike,
  VsCodeEditorLike,
  VsCodeFilesLike,
  VsCodeLike,
  WebviewLike,
  WebviewPanelLike,
  WorkspaceEditLike,
} from "./types.js";
export type { WebviewHtmlOptions } from "./html.js";
export { createNonce, renderWebviewHtml } from "./html.js";
export type { ThemeBridgeOptions } from "./theme-bridge.js";
export { connectThemeBridge, currentAppearance } from "./theme-bridge.js";
export { revealFileLabel } from "./reveal.js";
export type {
  CustomTabInputLike,
  TabGroupLike,
  TabLike,
  VsCodeClassLike,
  VsCodeCommandTargetsLike,
} from "./editor-command-targets.js";
export { EditorCommandTargets } from "./editor-command-targets.js";
export type {
  ExportKind,
  ExportToFileOptions,
  FileCommandMessageOverrides,
  FileCommandMessages,
  NewDocumentOptions,
} from "./file-commands.js";
export {
  IMAGE_EXPORT_KINDS,
  defaultFileCommandMessages,
  exportToFile,
  registerNewDocumentCommand,
} from "./file-commands.js";
export type { LineEdit } from "./text-lines.js";
export { minimalLineEdit, splitLines } from "./text-lines.js";
export type {
  DocumentWriteOptions,
  DocumentWriter,
  VsCodeDocumentEditLike,
} from "./document-writer.js";
export { createDocumentWriter } from "./document-writer.js";
export type {
  ModelerEditor,
  ModelerEditorDiagnostics,
  ModelerEditorOptions,
  ModelerEditorRegistration,
} from "./modeler-editor.js";
export { registerModelerEditor } from "./modeler-editor.js";
export type {
  DiagnosticCollectionLike,
  DiagnosticLike,
  NotationDiagnosticsOptions,
  NotationDocumentLike,
  NotationFindingLike,
  NotationFindingsLike,
  NotationInformationLike,
  OpenDocumentsCheck,
  OpenTextDocumentsLike,
  VsCodeDiagnosticsLike,
} from "./notation-diagnostics.js";
export { NotationDiagnostics } from "./notation-diagnostics.js";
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
