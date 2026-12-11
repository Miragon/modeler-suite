// Bundles one entry of the board macro into `outDir`: the editor page, its stylesheet and
// `dist/main.js`. The Forge app and the local harness each build their own entry with it.
import * as esbuild from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { editorBundle } from "event-storming-ide-editor/esbuild";

const here = dirname(fileURLToPath(import.meta.url));

export async function bundleEditor({ entry, outDir }) {
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await esbuild.build({
    ...editorBundle,
    entryPoints: [entry],
    outfile: resolve(outDir, "dist/main.js"),
    format: "esm",
    sourcemap: true,
    logLevel: "warning",
  });
  await cp(resolve(here, "editor-page"), outDir, { recursive: true });
}
