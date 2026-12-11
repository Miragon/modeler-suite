// Builds the Custom UI resources: the board editor (static/editor: its own view, the macro and the
// macro's modal), the space page that lists and creates boards (static/boards) and the macro's
// settings that pick one (static/board-picker). The app id from manifest.yml goes into the
// space page, which needs it for the custom content type `forge:<app>:<environment>:<module>`.
import * as esbuild from "esbuild";
import { cp, mkdir, readFile, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { bundleEditor } from "../bundle.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const manifest = await readFile(resolve(here, "manifest.yml"), "utf8");
const appId = manifest.match(/ari:cloud:ecosystem::app\/([0-9a-f-]{36})/)?.[1];
if (!appId) throw new Error("manifest.yml has no app id yet: run `npm run forge -- register`");

await bundleEditor({
  entry: resolve(here, "src/board.ts"),
  outDir: resolve(here, "static/editor"),
});

/** A small page of the app: its own bundle, `pages/<name>.html` and the shared `boards.css`. */
async function buildPage(entry, name) {
  const outDir = resolve(here, `static/${name}`);
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await esbuild.build({
    entryPoints: [resolve(here, `src/${entry}.ts`)],
    outfile: resolve(outDir, "dist/main.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    loader: { ".woff2": "file", ".woff": "file", ".ttf": "file" },
    assetNames: "fonts/[name]-[hash]",
    define: { __APP_ID__: JSON.stringify(appId) },
    logLevel: "warning",
  });
  await cp(resolve(here, `pages/${name}.html`), resolve(outDir, "index.html"));
  await cp(resolve(here, "pages/boards.css"), resolve(outDir, "boards.css"));
}

/**
 * The app's functions (page export, MCP tools), bundled with the suite's DOM-free Event Storming
 * packages into one file under src/, where Forge looks for handlers; the `@forge/*` packages stay for Forge.
 */
await esbuild.build({
  entryPoints: [resolve(here, "backend/index.ts")],
  outfile: resolve(here, "src/generated/backend.js"),
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  external: ["@forge/*"],
  logLevel: "warning",
});

await buildPage("boards", "boards");
await buildPage("board-picker", "board-picker");
console.log(
  "[event-storming-confluence-forge] built static/editor, boards, board-picker and src/generated",
);
