import { createRequire } from "node:module";
import { dirname } from "node:path";
import { ShippedWebview } from "@miragon/modeler-shell/testing/webview-bundle";
import type { PostedMessage } from "@miragon/modeler-shell/testing";
import { businessModelCanvasNotation } from "@miragon/business-model-canvas-dsl/notation";

export const WIDE = { width: 1280, height: 900 } as const;

export function countOf(messages: readonly PostedMessage[], type: string): number {
  return messages.filter((message) => message.type === type).length;
}

const extensionFolder = dirname(
  createRequire(import.meta.url).resolve("business-model-canvas-modeler/package.json"),
);

/** The kit's `csp` case: the extension built for production once per worker, the example canvas. */
export const shippedWebview = new ShippedWebview({
  app: extensionFolder,
  build: ["esbuild.config.mjs", "--production"],
  title: "Business Model Canvas",
  themes: businessModelCanvasNotation.themes,
  text: businessModelCanvasNotation.exampleText,
});
