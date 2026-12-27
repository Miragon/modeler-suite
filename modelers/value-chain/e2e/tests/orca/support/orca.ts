import { createRequire } from "node:module";
import { dirname } from "node:path";
import { ShippedOrcaEditor } from "@miragon/modeler-shell/testing/orca-editor-bundle";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";

const pluginFolder = dirname(
  createRequire(import.meta.url).resolve("value-chain-orca/package.json"),
);

/** The kit's `csp` case: the plugin built once per worker, the example in Orca's tab. */
export const shippedOrcaEditor = new ShippedOrcaEditor({
  app: pluginFolder,
  build: ["build.mjs"],
  text: valueChainNotation.exampleText,
});
