import { createRequire } from "node:module";
import { dirname } from "node:path";
import { ShippedOrcaEditor } from "@miragon/modeler-shell/testing/orca-editor-bundle";
import { businessModelCanvasNotation } from "@miragon/business-model-canvas-dsl/notation";

const orcaFolder = dirname(
  createRequire(import.meta.url).resolve("business-model-canvas-orca/package.json"),
);

/** The kit's `csp` case: the plugin built once per worker, under Orca's frame policy. */
export const shippedOrcaEditor = new ShippedOrcaEditor({
  app: orcaFolder,
  build: ["build.mjs"],
  text: businessModelCanvasNotation.exampleText,
});
