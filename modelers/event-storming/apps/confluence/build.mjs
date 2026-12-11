// Builds the local harness: the board macro with the fake bridge, served by harness/server.mjs.
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { bundleEditor } from "./bundle.mjs";

const here = dirname(fileURLToPath(import.meta.url));
await bundleEditor({
  entry: resolve(here, "src/harness/main.ts"),
  outDir: resolve(here, "harness/public/editor"),
});
console.log("[event-storming-confluence] built harness/public/editor");
