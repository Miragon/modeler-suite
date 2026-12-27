import { createRequire } from "node:module";
import { dirname } from "node:path";
import type { Page } from "@playwright/test";
import type { CollaborativeWardleyModeler } from "@miragon/wardley-renderer";
import type { ShellHandle } from "@miragon/modeler-shell";
import type { DiagramJsConnection } from "@miragon/modeler-shell/diagram-js";
import { VsCodeWebviewPage } from "@miragon/modeler-shell/testing";
import { ShippedWebview } from "@miragon/modeler-shell/testing/webview-bundle";
import type {
  StubTextDocument,
  StubWebviewPanel,
  VsCodeHostStub,
  VsCodeWebviewStub,
} from "@miragon/modeler-shell/testing/vscode-stub";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";

/*
 * The webview test page (e2e/webview/webview-test.html) runs the extension's webview inside the
 * shell's VS Code stub and publishes the webview's parts on window for the tests. With `host` it
 * runs the extension's document plumbing in the page too, against the shell's host stub.
 */
declare global {
  interface Window {
    __modelerShellVsCodeStub?: VsCodeWebviewStub;
    /** With `host`: the stand-in for VS Code, the map's document and the editor's panel. */
    vscodeHost?: { host: VsCodeHostStub; document: StubTextDocument; panel: StubWebviewPanel };
    shell?: ShellHandle;
    modeler?: CollaborativeWardleyModeler;
    connection?: DiagramJsConnection;
  }
}

/** The webview's page object: its documents are `example`, `empty` and `blank`. */
export function webview(page: Page): VsCodeWebviewPage {
  return new VsCodeWebviewPage(page);
}

const extensionFolder = dirname(
  createRequire(import.meta.url).resolve("wardley-mapping-modeler/package.json"),
);

/** The kit's `csp` case: the extension built for production once per worker, the example map. */
export const shippedWebview = new ShippedWebview({
  app: extensionFolder,
  build: ["esbuild.config.mjs", "--production"],
  title: "Wardley Map",
  themes: wardleyNotation.themes,
  text: wardleyNotation.exampleText,
});
