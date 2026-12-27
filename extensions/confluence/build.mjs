// Builds the Forge app from the notations in notation-apps.mjs: per notation its editor (the
// model's own view, the macro and the macro's modal) and its macro settings into static/<modeler>/;
// once the space page "Miragon models" into static/models/; and the functions (MCP tools, page
// export) for every notation into src/generated/backend.js, where Forge looks for handlers. The app
// id from manifest.yml goes into the pages, which need it for the custom content type
// `forge:<app>:<environment>:<module>`. Before it writes anything it checks that manifest.yml has
// the modules of every notation, so the list and the manifest cannot drift apart.
import { bundleModelEditor } from "@miragon/modeler-confluence/build";
import * as esbuild from "esbuild";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { notationApps } from "./notation-apps.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const manifestText = await readFile(resolve(here, "manifest.yml"), "utf8");
const appId = manifestText.match(/ari:cloud:ecosystem::app\/([0-9a-f-]{36})/)?.[1];
if (!appId) throw new Error("manifest.yml has no app id yet: run `npm run forge -- register`");
const entries = resolve(here, "generated");
await rm(entries, { recursive: true, force: true });
await mkdir(entries, { recursive: true });

async function entry(name, source) {
  const path = resolve(entries, `${name}.ts`);
  await writeFile(path, source);
  return path;
}

/** The app's own icon (the space page in the sidebar): the Miragon Komet of the suite's shell. */
const appIcon = resolve(here, "../../packages/shell/fixtures/brand/miragon-komet-blau.svg");

/** A notation's resource key in manifest.yml: Forge allows 23 characters. */
const modelerOf = (app) => app.replace(/-confluence$/, "");

const bundles = Object.fromEntries(
  await Promise.all(notationApps.map(async (app) => [app, await import(`${app}/esbuild`)])),
);

/** Every notation's packages from source, for the functions and the pages that list notations. */
const notationAlias = Object.assign(
  {},
  ...notationApps.map((app) => ({
    ...bundles[app].confluenceEditorBundle.alias,
    ...bundles[app].confluenceFunctionsBundle?.alias,
  })),
);

/** Every notation's DOM-free part: the functions take it as `virtual:notations`. */
const notationList = await entry(
  "notations",
  notationApps
    .map((app, index) => `import { confluenceNotation as n${index} } from "${app}/notation";`)
    .join("\n") +
    `\nexport const notations = [${notationApps.map((_, index) => `n${index}`).join(", ")}];\n`,
);

/**
 * A package's ES module build before its CommonJS or UMD one: an ES module bundle cannot hold a
 * UMD module's `require` of its own files (jsonc-parser's, which Value Chain and Context Maps read).
 */
const NODE_MAIN_FIELDS = ["module", "main"];

/** The notations as Node loads them: what the manifest is checked against. */
async function loadNotations() {
  const outfile = resolve(await mkdtemp(resolve(tmpdir(), "miragon-notations-")), "notations.mjs");
  await esbuild.build({
    entryPoints: [notationList],
    outfile,
    bundle: true,
    format: "esm",
    platform: "node",
    mainFields: NODE_MAIN_FIELDS,
    alias: notationAlias,
    logLevel: "error",
  });
  return (await import(outfile)).notations;
}

/** What manifest.yml lacks for the notations: one line per missing module or resource. */
function missingModules(manifest, notations) {
  const modules = manifest.modules ?? {};
  const has = (type, matches) => (modules[type] ?? []).some(matches);
  const resources = manifest.resources ?? [];
  const missing = [];
  notationApps.forEach((app, index) => {
    const modeler = modelerOf(app);
    const { moduleKey } = notations[index];
    if (
      !has(
        "confluence:customContent",
        (m) => m.key === moduleKey && m.resource === `${modeler}/editor`,
      )
    ) {
      missing.push(`confluence:customContent ${moduleKey} (resource ${modeler}/editor)`);
    }
    const macro = (m) =>
      m.key === `${moduleKey}-embed` &&
      m.resource === `${modeler}/editor` &&
      m.config?.resource === `${modeler}/picker` &&
      m.adfExport?.function === "model-export";
    if (!has("macro", macro)) {
      missing.push(`macro ${moduleKey}-embed (editor, picker ${modeler}/picker, adfExport)`);
    }
    const resource = resources.find((each) => each.key === modeler);
    if (
      resource?.path !== `static/${modeler}` ||
      !resource.entry?.editor ||
      !resource.entry?.picker
    ) {
      missing.push(`resource ${modeler} (path static/${modeler}, entries editor and picker)`);
    }
  });
  if (!has("confluence:spacePage", (m) => m.key === "miragon-models" && m.resource === "models")) {
    missing.push("confluence:spacePage miragon-models (resource models)");
  }
  if (!resources.some((each) => each.key === "models" && each.path === "static/models")) {
    missing.push("resource models (path static/models)");
  }
  return missing;
}

const notations = await loadNotations();
const missing = missingModules(parse(manifestText), notations);
if (missing.length > 0) {
  throw new Error(`manifest.yml lacks what notation-apps.mjs needs:\n- ${missing.join("\n- ")}`);
}

/** A page around the model choosers: its bundle, `pages/<page>.html` and `models.css`. */
async function buildPage(outDir, page, entryPoint) {
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await esbuild.build({
    entryPoints: [entryPoint],
    outfile: resolve(outDir, "dist/main.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    alias: notationAlias,
    loader: { ".woff2": "file", ".woff": "file", ".ttf": "file" },
    assetNames: "fonts/[name]-[hash]",
    define: { __APP_ID__: JSON.stringify(appId) },
    logLevel: "warning",
  });
  await cp(resolve(here, `pages/${page}.html`), resolve(outDir, "index.html"));
  await cp(resolve(here, "pages/models.css"), resolve(outDir, "models.css"));
}

/**
 * A resource's entries are HTML files directly in its folder (`<entry>.html`, which Forge's modal
 * needs too): each part is built into its own folder and gets an entry page next to it.
 */
async function entryPage(resourceDir, part) {
  const page = await readFile(resolve(resourceDir, part, "index.html"), "utf8");
  const rebased = page.replace(/(href|src)="(?![a-z]+:|\/)/g, `$1="${part}/`);
  await writeFile(resolve(resourceDir, `${part}.html`), rebased);
}

await rm(resolve(here, "static"), { recursive: true, force: true });

for (const app of notationApps) {
  const modeler = modelerOf(app);
  await bundleModelEditor({
    entry: await entry(
      `${app}-editor`,
      `import { createConfluenceEditor } from "${app}/editor";\n` +
        `import { ForgeEditor } from "../src/editor.ts";\n` +
        `await new ForgeEditor(createConfluenceEditor).start();\n`,
    ),
    outDir: resolve(here, `static/${modeler}/editor`),
    esbuildOptions: bundles[app].confluenceEditorBundle,
    define: {
      __APP_ID__: JSON.stringify(appId),
      __EDITOR_RESOURCE__: JSON.stringify(`${modeler}/editor`),
    },
  });
  await buildPage(
    resolve(here, `static/${modeler}/picker`),
    "picker",
    await entry(
      `${app}-picker`,
      `import { confluenceNotation } from "${app}/notation";\n` +
        `import { MacroPicker } from "../src/models-page.ts";\n` +
        `await new MacroPicker(confluenceNotation).start();\n`,
    ),
  );
  for (const part of ["editor", "picker"]) {
    await entryPage(resolve(here, `static/${modeler}`), part);
  }
  // The macro's and its settings' icon in manifest.yml (`resource:<modeler>;icon.svg`), and the
  // picker's beside a model without a picture.
  await cp(bundles[app].confluenceIcon, resolve(here, `static/${modeler}/icon.svg`));
}

await buildPage(
  resolve(here, "static/models"),
  "models",
  await entry(
    "space-page",
    `import { notations } from "./notations.ts";\n` +
      `import { SpacePage } from "../src/models-page.ts";\n` +
      `await new SpacePage(notations).start();\n`,
  ),
);

// The space page's icon in the sidebar (`resource:models;app-icon.svg`), and each notation's for
// its tab and rows, by module key.
const spacePageIcons = resolve(here, "static/models/icons");
await mkdir(spacePageIcons, { recursive: true });
await cp(appIcon, resolve(here, "static/models/app-icon.svg"));
for (const [index, app] of notationApps.entries()) {
  await cp(
    bundles[app].confluenceIcon,
    resolve(spacePageIcons, `${notations[index].moduleKey}.svg`),
  );
}

const notationsModule = {
  name: "notations",
  setup(build) {
    build.onResolve({ filter: /^virtual:notations$/ }, () => ({ path: notationList }));
  },
};

await esbuild.build({
  entryPoints: [resolve(here, "backend/index.ts")],
  outfile: resolve(here, "src/generated/backend.js"),
  bundle: true,
  format: "esm",
  platform: "node",
  mainFields: NODE_MAIN_FIELDS,
  // Forge's bundler parses this file again with a Babel that knows no private class methods.
  target: "es2020",
  external: ["@forge/*"],
  alias: notationAlias,
  plugins: [notationsModule],
  logLevel: "warning",
});

console.log(`[miragon-modeler-confluence] built ${notationApps.join(", ")} and src/generated`);
