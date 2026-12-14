// Builds the diagram for the local harness of @miragon/modeler-confluence into harness-build/.
import { bundleModelEditor } from "@miragon/modeler-confluence/build";
import { confluenceEditorBundle } from "./esbuild.mjs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
await bundleModelEditor({
  entry: resolve(here, "src/harness.ts"),
  outDir: resolve(here, "harness-build"),
  esbuildOptions: confluenceEditorBundle,
});
console.log("[team-topologies-confluence] built harness-build");
