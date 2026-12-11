// Builds the macro's Custom UI resource into static/editor, which manifest.yml serves.
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { bundleEditor } from "../bundle.mjs";

const here = dirname(fileURLToPath(import.meta.url));
await bundleEditor({
  entry: resolve(here, "src/main.ts"),
  outDir: resolve(here, "static/editor"),
});
console.log("[event-storming-confluence-forge] built static/editor");
