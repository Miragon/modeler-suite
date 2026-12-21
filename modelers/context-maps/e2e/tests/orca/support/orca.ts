import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";

import { OrcaPage } from "@miragon/modeler-shell/testing";
import { ShippedOrcaEditor } from "@miragon/modeler-shell/testing/orca-editor-bundle";
import type { OrcaEditorStub } from "@miragon/modeler-shell/testing/orca-stub";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

const EXAMPLE_MAP = contextMapsNotation.exampleText;

/*
 * The Orca test page (e2e/webview/orca-test.html, the shell's OrcaEditorTestPage) runs the Orca
 * editor inside the shell's Orca stub and publishes the editor's parts on window for the tests.
 */
declare global {
  interface Window {
    __modelerShellOrcaStub?: OrcaEditorStub;
  }
}

export interface OpenOrcaOptions {
  size?: { width: number; height: number };
  theme?: "light" | "dark";
  map?: string;
  text?: string;
  readOnly?: boolean;
}

/** Opens the editor as Orca would and resolves once its first import has settled. */
export async function openOrcaEditor(page: Page, options: OpenOrcaOptions = {}): Promise<void> {
  await new OrcaPage(page).open({
    size: options.size,
    theme: options.theme,
    document: options.map,
    text: options.text,
    readOnly: options.readOnly,
  });
}

/** What the stub knows of Orca's tab after the session sent what it held back. */
export async function orcaTab(
  page: Page,
): Promise<{ text: string; disk: string; dirty: boolean; banner: boolean; edits: number }> {
  return page.evaluate(async () => {
    const stub = window.__modelerShellOrcaStub!;
    await stub.idle();
    return {
      text: stub.text,
      disk: stub.disk,
      dirty: stub.dirty,
      banner: stub.banner,
      edits: stub.edits.length,
    };
  });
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
