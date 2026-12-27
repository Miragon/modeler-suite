import { createRequire } from "node:module";
import { dirname } from "node:path";
import type { CollaborativeEventStormingModeler } from "@miragon/event-storming-renderer";
import type { ShellHandle } from "@miragon/modeler-shell";
import type { DiagramJsConnection } from "@miragon/modeler-shell/diagram-js";
import { ShippedOrcaEditor } from "@miragon/modeler-shell/testing/orca-editor-bundle";
import type { OrcaEditorStub } from "@miragon/modeler-shell/testing/orca-stub";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";

/*
 * The Orca test page (e2e/webview/orca-test.html) runs the Orca editor inside the shell's Orca stub
 * and publishes the editor's parts on window for the tests.
 */
declare global {
  interface Window {
    __modelerShellOrcaStub?: OrcaEditorStub;
    shell?: ShellHandle;
    modeler?: CollaborativeEventStormingModeler;
    connection?: DiagramJsConnection;
  }
}

const pluginFolder = dirname(
  createRequire(import.meta.url).resolve("event-storming-orca/package.json"),
);

/** The kit's `csp` case: the plugin built once per worker, the example board in Orca's tab. */
export const shippedOrcaEditor = new ShippedOrcaEditor({
  app: pluginFolder,
  build: ["build.mjs"],
  text: eventStormingNotation.exampleText,
});
