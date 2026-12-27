import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import type { CollaborativeTeamTopologiesModeler } from "@miragon/team-topologies-renderer";
import type { ShellHandle } from "@miragon/modeler-shell";
import type { DiagramJsConnection } from "@miragon/modeler-shell/diagram-js";
import { OrcaPage } from "@miragon/modeler-shell/testing";
import { ShippedOrcaEditor } from "@miragon/modeler-shell/testing/orca-editor-bundle";
import type { OrcaEditorStub } from "@miragon/modeler-shell/testing/orca-stub";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

const EXAMPLE_MAP = teamTopologiesNotation.exampleText;

/*
 * The Orca test page (e2e/webview/orca-test.html) runs apps/orca/src/main.ts inside the shell's
 * Orca stub and publishes the editor's parts on window for the tests.
 */
declare global {
  interface Window {
    __modelerShellOrcaStub?: OrcaEditorStub;
    shell?: ShellHandle;
    modeler?: CollaborativeTeamTopologiesModeler;
    connection?: DiagramJsConnection;
  }
}

/** The Orca editor on its test page (e2e/webview/orca-test.html). */
export function orcaEditor(page: Page): OrcaPage {
  return new OrcaPage(page);
}

const appsOrca = fileURLToPath(new URL("../../../../apps/orca", import.meta.url));

/**
 * The built plugin as Orca's isolated frame loads it, for the shell kit's `csp` case: apps/orca
 * built once per worker, its editor under Orca's frame policy with the shell's Orca stub.
 */
export const shippedOrcaEditor = new ShippedOrcaEditor({
  app: appsOrca,
  build: ["build.mjs"],
  text: EXAMPLE_MAP,
});
