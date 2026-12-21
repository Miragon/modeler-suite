import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import type { CollaborativeTeamTopologiesModeler } from "@miragon/team-topologies-renderer";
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
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

const EXAMPLE_MAP = teamTopologiesNotation.exampleText;

/*
 * The webview test page (e2e/webview/webview-test.html) runs apps/vscode/src/webview/main.ts inside
 * the modeler shell's VS Code stub and publishes the webview's parts on window for the tests. With
 * `host` it runs the extension's document plumbing in the page too, against the shell's host stub.
 */
declare global {
  interface Window {
    __modelerShellVsCodeStub?: VsCodeWebviewStub;
    /** With `host`: the stand-in for VS Code, the diagram's document and the editor's panel. */
    vscodeHost?: { host: VsCodeHostStub; document: StubTextDocument; panel: StubWebviewPanel };
    shell?: ShellHandle;
    modeler?: CollaborativeTeamTopologiesModeler;
    connection?: DiagramJsConnection;
  }
}

/** The webview on its test page (e2e/webview/webview-test.html). */
export function webview(page: Page): VsCodeWebviewPage {
  return new VsCodeWebviewPage(page);
}

/** The document the canvas shows right now, parsed. */
export async function exportedDocument(page: Page): Promise<{
  title: string;
  nodes: Array<{ id: string; label: string; position: { x: number; y: number } }>;
}> {
  return page.evaluate(() => JSON.parse(window.modeler!.exportText()) as never);
}

/** The zoom readout of the shell's zoom panel, e.g. "100%". */
export function zoomReadout(page: Page): Promise<string | null> {
  return page.locator('[data-zoom="actual"]').textContent();
}

const appsVscode = fileURLToPath(new URL("../../../../apps/vscode", import.meta.url));

/**
 * The shipped webview as VS Code loads it, for the shell kit's `csp` case: apps/vscode built for
 * production once per worker, its bundle behind renderWebviewHtml's document and CSP with the
 * shell's VS Code stub, and the example handed over through `init` as the extension does.
 */
export const shippedWebview = new ShippedWebview({
  app: appsVscode,
  build: ["esbuild.config.mjs", "--production"],
  title: "Team Topologies Diagram",
  themes: teamTopologiesNotation.themes,
  text: EXAMPLE_MAP,
});
