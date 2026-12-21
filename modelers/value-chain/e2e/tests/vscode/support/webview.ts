import { createRequire } from "node:module";
import { dirname } from "node:path";
import { ShippedWebview } from "@miragon/modeler-shell/testing/webview-bundle";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";

const extensionFolder = dirname(
  createRequire(import.meta.url).resolve("value-chain-modeler/package.json"),
);

/** The kit's `csp` case: the extension built for production once per worker, the example. */
export const shippedWebview = new ShippedWebview({
  app: extensionFolder,
  build: ["esbuild.config.mjs", "--production"],
  title: "Value Chain Diagram",
  themes: valueChainNotation.themes,
  text: valueChainNotation.exampleText,
});
