import type { CollaborativeDiagram } from '@miragon/__NOTATION__-renderer';
import type { ShellHandle } from '@miragon/modeler-shell';
import type { DiagramJsConnection } from '@miragon/modeler-shell/diagram-js';
import type {
  StubTextDocument,
  StubWebviewPanel,
  VsCodeHostStub,
  VsCodeWebviewStub,
} from '@miragon/modeler-shell/testing/vscode-stub';
import type { OrcaEditorStub } from '@miragon/modeler-shell/testing/orca-stub';

/**
 * What the test pages and the web app publish for the suite (the shell's test page classes and
 * page objects wait for the ready flags themselves); the shipped bundles publish nothing.
 */
declare global {
  interface Window {
    /** The shell's VS Code stub, on the test page and around the production bundle alike. */
    __modelerShellVsCodeStub?: VsCodeWebviewStub;
    /** With `?host`: the stand-in for VS Code, the diagram's document and the editor's panel. */
    vscodeHost?: { host: VsCodeHostStub; document: StubTextDocument; panel: StubWebviewPanel };
    /** The shell's Orca stub, on the Orca test page and around the built plugin alike. */
    __modelerShellOrcaStub?: OrcaEditorStub;
    shell?: ShellHandle;
    modeler?: CollaborativeDiagram;
    connection?: DiagramJsConnection;
    /** The web app (apps/webapp/src/main.ts). */
    app?: {
      ready: boolean;
      shell: ShellHandle;
      canvas: { modeler: CollaborativeDiagram };
      connection: DiagramJsConnection;
      destroy(): void;
    };
  }
}
