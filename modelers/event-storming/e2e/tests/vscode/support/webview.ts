import { createRequire } from "node:module";
import { dirname } from "node:path";
import type { CollaborativeEventStormingModeler } from "@miragon/event-storming-renderer";
import type { ShellHandle } from "@miragon/modeler-shell";
import type { DiagramJsConnection } from "@miragon/modeler-shell/diagram-js";
import { ShippedWebview } from "@miragon/modeler-shell/testing/webview-bundle";
import type {
  StubTextDocument,
  StubWebviewPanel,
  VsCodeHostStub,
  VsCodeWebviewStub,
} from "@miragon/modeler-shell/testing/vscode-stub";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";

/*
 * The webview test page (e2e/webview/webview-test.html) runs the extension's webview inside the
 * shell's VS Code stub and publishes the webview's parts on window for the tests. With `host` it
 * runs the extension's document plumbing in the page too, against the shell's host stub.
 */
declare global {
  interface Window {
    __modelerShellVsCodeStub?: VsCodeWebviewStub;
    /** With `host`: the stand-in for VS Code, the board's document and the editor's panel. */
    vscodeHost?: { host: VsCodeHostStub; document: StubTextDocument; panel: StubWebviewPanel };
    shell?: ShellHandle;
    modeler?: CollaborativeEventStormingModeler;
    connection?: DiagramJsConnection;
  }
}

const extensionFolder = dirname(
  createRequire(import.meta.url).resolve("event-storming-modeler/package.json"),
);

/** The kit's `csp` case: the extension built for production once per worker, the example board. */
export const shippedWebview = new ShippedWebview({
  app: extensionFolder,
  build: ["esbuild.config.mjs", "--production"],
  title: "Event Storming Board",
  themes: eventStormingNotation.themes,
  text: eventStormingNotation.exampleText,
});
