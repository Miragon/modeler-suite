// "@miragon/modeler-shell/testing/vscode-stub": a stand-in for VS Code around a webview test page,
// and (0.8) for the extension host's `vscode` namespace as the document plumbing uses it.
export {
  installVsCodeWebviewStub,
  STUB_SETTING_KEY,
  stubOptionsFromSearch,
} from "./testing/vscode-stub.js";
export type {
  CspViolation,
  StubbedVsCodeApi,
  StubWindow,
  VsCodeWebviewStub,
  VsCodeWebviewStubOptions,
} from "./testing/vscode-stub.js";
export { createVsCodeHostStub } from "./testing/vscode-host-stub.js";
export type {
  EndOfLine,
  OpenCustomEditorOptions,
  StubTextDocument,
  StubTextEdit,
  StubWebviewPanel,
  VsCodeHostStub,
  VsCodeHostStubOptions,
} from "./testing/vscode-host-stub.js";
export {
  VsCodeWebviewTestPage,
  type VsCodeWebviewTestPageOptions,
} from "./testing/vscode-webview-test-page.js";
export type { PublishedEditor, TestDocuments } from "./testing/test-page.js";
export type { ColorThemeKind } from "./testing/vscode-theme-kind.js";
export { VsCodeThemeKind } from "./testing/vscode-theme-kind.js";
export { createDesignIqStub } from "./testing/design-iq-stub.js";
export type {
  DesignIqStub,
  DesignIqStubHandle,
  DesignIqStubOptions,
} from "./testing/design-iq-stub.js";
