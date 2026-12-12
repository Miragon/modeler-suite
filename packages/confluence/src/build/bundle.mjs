// Bundles one modeler's editor entry for a Confluence frame into `outDir`: the editor page from
// ../browser/editor-page, its stylesheet and `dist/main.js`. The Forge app and a notation's local
// harness each build their entry with it; `esbuildOptions` are the notation's own (its loaders).
import * as esbuild from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const editorPage = resolve(dirname(fileURLToPath(import.meta.url)), "../browser/editor-page");

export async function bundleModelEditor({ entry, outDir, esbuildOptions = {}, define = {} }) {
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await esbuild.build({
    ...esbuildOptions,
    entryPoints: [entry],
    outfile: resolve(outDir, "dist/main.js"),
    format: "esm",
    sourcemap: true,
    define: { ...esbuildOptions.define, ...define },
    logLevel: "warning",
  });
  await cp(editorPage, outDir, { recursive: true });
}
