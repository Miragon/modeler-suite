import type { CollaborativeValueChainModeler } from "@miragon/value-chain-renderer";
import type { ShellHandle } from "@miragon/modeler-shell";
import type { DiagramJsConnection } from "@miragon/modeler-shell/diagram-js";
import type { OrcaEditorStub } from "@miragon/modeler-shell/testing/orca-stub";
import type {
  StubTextDocument,
  StubWebviewPanel,
  VsCodeHostStub,
  VsCodeWebviewStub,
} from "@miragon/modeler-shell/testing/vscode-stub";

/* What the test pages publish on window for the tests (never the shipped bundles). */
declare global {
  interface Window {
    __modelerShellVsCodeStub?: VsCodeWebviewStub;
    __modelerShellOrcaStub?: OrcaEditorStub;
    /** With `?host`: the stand-in for VS Code, the diagram's document and the editor's panel. */
    vscodeHost?: { host: VsCodeHostStub; document: StubTextDocument; panel: StubWebviewPanel };
    shell?: ShellHandle;
    modeler?: CollaborativeValueChainModeler;
    connection?: DiagramJsConnection;
  }
}
