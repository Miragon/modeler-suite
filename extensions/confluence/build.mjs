// Builds the Forge app from the notations in notation-apps.mjs: per notation its editor (the
// model's own view, the macro and the macro's modal), its space page and its macro settings, into
// static/<modeler>/; and the functions (MCP tools, page export) for every notation into
// src/generated/backend.js, where Forge looks for handlers. The app id from manifest.yml goes into
// the pages, which need it for the custom content type `forge:<app>:<environment>:<module>`.
import { bundleModelEditor } from "@miragon/modeler-confluence/build";
import * as esbuild from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { notationApps } from "./notation-apps.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const manifest = await readFile(resolve(here, "manifest.yml"), "utf8");
const appId = manifest.match(/ari:cloud:ecosystem::app\/([0-9a-f-]{36})/)?.[1];
if (!appId) throw new Error("manifest.yml has no app id yet: run `npm run forge -- register`");
const entries = resolve(here, "generated");
await rm(entries, { recursive: true, force: true });
await mkdir(entries, { recursive: true });

/**
 * A resource's entries are HTML files directly in its folder (`<entry>.html`, which Forge's modal
 * needs too): each part is built into its own folder and gets an entry page next to it.
 */
async function entryPage(resourceDir, part) {
  const page = await readFile(resolve(resourceDir, part, "index.html"), "utf8");
  const rebased = page.replace(/(href|src)="(?![a-z]+:|\/)/g, `$1="${part}/`);
  await writeFile(resolve(resourceDir, `${part}.html`), rebased);
}

async function entry(name, source) {
  const path = resolve(entries, `${name}.ts`);
  await writeFile(path, source);
  return path;
}

/** A page of a notation: its bundle, `pages/<page>.html` and the shared `models.css`. */
async function buildPage(app, modeler, page, place) {
  const outDir = resolve(here, `static/${modeler}/${page}`);
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await esbuild.build({
    entryPoints: [
      await entry(
        `${app}-${page}`,
        `import { confluenceNotation } from "${app}/notation";\n` +
          `import { ModelsPage } from "../src/models-page.ts";\n` +
          `await new ModelsPage(confluenceNotation, "${place}").start();\n`,
      ),
    ],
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
  await cp(resolve(here, `pages/${page}.html`), resolve(outDir, "index.html"));
  await cp(resolve(here, "pages/models.css"), resolve(outDir, "models.css"));
}

/** A notation's resource key in manifest.yml: Forge allows 23 characters. */
const modelerOf = (app) => app.replace(/-confluence$/, "");

await rm(resolve(here, "static"), { recursive: true, force: true });

for (const app of notationApps) {
  const modeler = modelerOf(app);
  const { confluenceEditorBundle } = await import(`${app}/esbuild`);
  await bundleModelEditor({
    entry: await entry(
      `${app}-editor`,
      `import { createConfluenceEditor } from "${app}/editor";\n` +
        `import { ForgeEditor } from "../src/editor.ts";\n` +
        `await new ForgeEditor(createConfluenceEditor).start();\n`,
    ),
    outDir: resolve(here, `static/${modeler}/editor`),
    esbuildOptions: confluenceEditorBundle,
    define: {
      __APP_ID__: JSON.stringify(appId),
      __EDITOR_RESOURCE__: JSON.stringify(`${modeler}/editor`),
    },
  });
  await buildPage(app, modeler, "models", "space page");
  await buildPage(app, modeler, "picker", "macro settings");
  for (const part of ["editor", "models", "picker"]) {
    await entryPage(resolve(here, `static/${modeler}`), part);
  }
}

/** `virtual:notations`: every notation's DOM-free part, for the functions. */
const notationsModule = {
  name: "notations",
  setup(build) {
    build.onResolve({ filter: /^virtual:notations$/ }, () => ({
      path: "notations",
      namespace: "notations",
    }));
    build.onLoad({ filter: /.*/, namespace: "notations" }, () => ({
      resolveDir: here,
      loader: "js",
      contents:
        notationApps
          .map((app, index) => `import { confluenceNotation as n${index} } from "${app}/notation";`)
          .join("\n") +
        `\nexport const notations = [${notationApps.map((_, index) => `n${index}`).join(", ")}];\n`,
    }));
  },
};

await esbuild.build({
  entryPoints: [resolve(here, "backend/index.ts")],
  outfile: resolve(here, "src/generated/backend.js"),
  bundle: true,
  format: "esm",
  platform: "node",
  // Forge's bundler parses this file again with a Babel that knows no private class methods.
  target: "es2020",
  external: ["@forge/*"],
  plugins: [notationsModule],
  logLevel: "warning",
});

console.log(`[miragon-modeler-confluence] built ${notationApps.join(", ")} and src/generated`);
