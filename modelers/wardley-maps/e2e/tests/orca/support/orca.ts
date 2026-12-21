import { createRequire } from "node:module";
import { dirname } from "node:path";
import type { Page } from "@playwright/test";
import type { CollaborativeWardleyModeler } from "@miragon/wardley-renderer";
import type { ShellHandle } from "@miragon/modeler-shell";
import type { DiagramJsConnection } from "@miragon/modeler-shell/diagram-js";
import { OrcaPage } from "@miragon/modeler-shell/testing";
import { ShippedOrcaEditor } from "@miragon/modeler-shell/testing/orca-editor-bundle";
import type { OrcaEditorStub } from "@miragon/modeler-shell/testing/orca-stub";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";

/*
 * The Orca test page (e2e/webview/orca-test.html) runs the Orca editor inside the shell's Orca stub
 * and publishes the editor's parts on window for the tests.
 */
declare global {
  interface Window {
    __modelerShellOrcaStub?: OrcaEditorStub;
    shell?: ShellHandle;
    modeler?: CollaborativeWardleyModeler;
    connection?: DiagramJsConnection;
  }
}

/** The Orca editor's page object: its documents are `example`, `empty` and `blank`. */
export function orcaEditor(page: Page): OrcaPage {
  return new OrcaPage(page);
}

const pluginFolder = dirname(
  createRequire(import.meta.url).resolve("wardley-maps-orca/package.json"),
);

/** The kit's `csp` case: the plugin built once per worker, the example map in Orca's tab. */
export const shippedOrcaEditor = new ShippedOrcaEditor({
  app: pluginFolder,
  build: ["build.mjs"],
  text: wardleyNotation.exampleText,
});
