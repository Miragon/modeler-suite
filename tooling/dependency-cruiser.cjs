const { readdirSync, existsSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const { readModelerBoundaries } = require("./modeler-boundaries.cjs");

/** How every config of the suite cruises: TypeScript sources, workspace links kept as they are. */
const cruiseOptions = {
  doNotFollow: { path: "node_modules" },
  preserveSymlinks: true,
  tsConfig: { fileName: "tsconfig.json" },
  tsPreCompilationDeps: true,
  enhancedResolveOptions: {
    exportsFields: ["exports"],
    conditionNames: ["import", "require", "node", "default", "types"],
  },
};

/** The npm names of every modeler's packages and apps: what code outside a modeler never imports. */
function modelerWorkspaceNames() {
  const modelers = join(__dirname, "../modelers");
  return readdirSync(modelers).flatMap((modeler) =>
    ["packages", "apps"].flatMap((kind) => {
      const folder = join(modelers, modeler, kind);
      if (!existsSync(folder)) return [];
      return readdirSync(folder)
        .map((name) => join(folder, name, "package.json"))
        .filter((manifest) => existsSync(manifest))
        .map((manifest) => JSON.parse(readFileSync(manifest, "utf8")).name);
    }),
  );
}

/** A regular expression that matches any of the names, taken literally. */
function anyOf(names) {
  return `(${names.map((name) => name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("|")})`;
}

/**
 * The Confluence app's boundaries inside a modeler: only its `apps/confluence` uses
 * @miragon/modeler-confluence, through the package's exports, and its notation stays DOM-free,
 * because the Forge functions bundle it for Node.
 */
const confluenceRules = [
  {
    name: "confluence-only-in-confluence-app",
    comment:
      "Only a modeler's apps/confluence imports @miragon/modeler-confluence: the renderer, the " +
      "IDE editor and the other apps know nothing of Confluence.",
    severity: "error",
    from: { path: "^(packages|apps)/", pathNot: "^apps/confluence/" },
    to: { path: "@miragon/modeler-confluence" },
  },
  {
    name: "confluence-through-exports",
    comment:
      "apps/confluence uses @miragon/modeler-confluence through its exports (., ./server, " +
      "./testing, ./build), never a path into packages/confluence/src.",
    severity: "error",
    from: { path: "^apps/confluence/" },
    to: { path: "(^|/)packages/confluence/" },
  },
  {
    name: "confluence-notation-dom-free",
    comment:
      "A notation's src/notation.ts and its reading class run in the Forge functions (Node): no " +
      "shell, no stylesheet, no browser entry of @miragon/modeler-confluence, no editor.",
    severity: "error",
    from: { path: "^apps/confluence/src/(notation|[\\w-]+-reading)\\.ts$" },
    to: {
      path: [
        "@miragon/modeler-shell",
        "\\.css$",
        "@miragon/modeler-confluence/src/(browser|testing)/",
        "(^apps/confluence/src/|^\\./)(editor|harness)(\\.[jt]s)?$",
        "node_modules/(diagram-js|tiny-svg|min-dom)",
      ],
    },
  },
];

/**
 * S8 of docs/architecture/rules.md: the boundaries of a modeler's operations package
 * (packages/operations), its engine and reading on the kit @miragon/modeler-operations. They bind
 * nothing in a modeler that has none yet.
 */
const operationsRules = [
  {
    name: "operations-no-designiq",
    comment:
      "S8: dependencies run from designIQ to the suite, never back (design-iq ADR 0011): an " +
      "operations package imports no @designiq/* and none of designIQ's packages published under " +
      "@miragon.",
    severity: "error",
    from: { path: "^packages/operations/" },
    to: { path: "(^|/node_modules/)(@designiq/|@miragon/design-iq-)" },
  },
  {
    name: "operations-runs-anywhere",
    comment:
      "S8: an operations package's src imports no Node builtin: a host runs it in a worker, a " +
      "browser or an MCP App widget. Type-only imports are erased and pass.",
    severity: "error",
    from: { path: "^packages/operations/src/" },
    to: { dependencyTypes: ["core"], dependencyTypesNot: ["type-only"] },
  },
  {
    name: "operations-src-without-conformance",
    comment:
      "S8: the kit's ./conformance is the tests' (it runs on node:assert and carries a toy " +
      "engine): an operations package's src imports the kit's root entry only.",
    severity: "error",
    from: { path: "^packages/operations/src/" },
    to: { path: "(^|/node_modules/)@miragon/modeler-operations/(dist/)?conformance" },
  },
  {
    name: "operations-for-hosts-only",
    comment:
      "S8: an operations package is for a host without a canvas (designIQ, a local tool): no other " +
      "workspace of a modeler imports one or the kit, so no renderer and no app ships an engine.",
    severity: "error",
    from: { path: "^(packages|apps|e2e)/", pathNot: "^packages/operations/" },
    to: { path: ["^packages/operations/", "(^|/node_modules/)@miragon/[^/]+-operations(/|$)"] },
  },
];

/** The manifest of a workspace: its folder in the modeler and its npm name. */
function workspaceAt(modelerRoot, folder) {
  const manifest = JSON.parse(readFileSync(join(modelerRoot, folder, "package.json"), "utf8"));
  return { folder, name: manifest.name, exports: manifest.exports ?? {} };
}

function workspacesOf(modelerRoot, kind) {
  const folder = join(modelerRoot, kind);
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => existsSync(join(folder, name, "package.json")))
    .map((name) => workspaceAt(modelerRoot, `${kind}/${name}`));
}

/** A path pattern for a workspace, reached by a relative path, a tsconfig alias or its npm name. */
function reached(workspaces) {
  if (workspaces.length === 0) return [];
  return [
    `^${anyOf(workspaces.map((workspace) => workspace.folder))}/`,
    `(^|/)node_modules/${anyOf(workspaces.map((workspace) => workspace.name))}(/|$)`,
  ];
}

function escaped(text) {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

/**
 * The layers of a modeler, inner first: its schema model, its format packages (the other DOM-free
 * packages), its DOM packages (the renderer and what stands beside it), its apps, its e2e suite.
 */
function modelerLayers(modelerRoot) {
  const { domFreePackages } = readModelerBoundaries(modelerRoot);
  const packages = workspacesOf(modelerRoot, "packages");
  const apps = workspacesOf(modelerRoot, "apps");
  const inPackages = (names) => packages.filter((workspace) => names.includes(workspace.folder));
  const domFree = domFreePackages.map((name) => `packages/${name}`);
  return {
    schemaModel: inPackages(["packages/schema-model"]),
    format: inPackages(domFree.filter((folder) => folder !== "packages/schema-model")),
    dom: packages.filter((workspace) => !domFree.includes(workspace.folder)),
    apps,
    e2e: existsSync(join(modelerRoot, "e2e/package.json")) ? [workspaceAt(modelerRoot, "e2e")] : [],
  };
}

/** The suite rules S1 to S4 of docs/architecture/rules.md, for one modeler. */
function suiteRules(modelerRoot) {
  const layers = modelerLayers(modelerRoot);
  const fromLayer = (workspaces) => `^${anyOf(workspaces.map((workspace) => workspace.folder))}/`;
  const ideEditor = layers.apps.find((app) => app.folder === "apps/ide-editor");
  // An app the modeler's other apps build on, named in `modelerSuite.appLibraries` (the board's
  // editors, which bundle the other modelers' renderers): reached by its npm name only.
  const { appLibraries } = readModelerBoundaries(modelerRoot);
  const libraries = layers.apps.filter((app) => appLibraries.includes(app.folder));
  // The IDE editor's entries its hosts mount it with: the editor and the options that bundle it.
  const ideEditorEntries = ideEditor
    ? [".", "./esbuild"]
        .map((entry) => ideEditor.exports[entry])
        .filter((target) => typeof target === "string")
    : [];
  const hosts = layers.apps.some((app) => app.folder === "apps/confluence")
    ? "^apps/(vscode/src/(?!webview/)|confluence/src/(?!(editor|harness)\\.ts$))"
    : "^apps/vscode/src/(?!webview/)";
  return [
    {
      name: "layer-schema-model-innermost",
      comment: "S1: the schema model imports no other workspace of its modeler.",
      severity: "error",
      from: { path: fromLayer(layers.schemaModel) },
      to: { path: reached([...layers.format, ...layers.dom, ...layers.apps, ...layers.e2e]) },
    },
    {
      name: "layer-format-below-renderer",
      comment:
        "S1: a format package (DSL, transforms, layout, files) imports only the schema model and other format packages.",
      severity: "error",
      from: { path: fromLayer(layers.format) },
      to: { path: reached([...layers.dom, ...layers.apps, ...layers.e2e]) },
    },
    {
      name: "layer-renderer-below-apps",
      comment: "S1: the renderer and the other DOM packages import no app and no e2e code.",
      severity: "error",
      from: { path: fromLayer(layers.dom) },
      to: { path: reached([...layers.apps, ...layers.e2e]) },
    },
    {
      name: "layer-apps-below-e2e",
      comment: "S1: no app imports the e2e suite.",
      severity: "error",
      from: { path: fromLayer(layers.apps) },
      to: { path: reached(layers.e2e) },
    },
    {
      name: "hosts-read-notation-not-renderer",
      comment:
        "S2: a host (the extension side of apps/vscode, apps/confluence but for its editor) takes " +
        "what it knows of the notation from the format package's ./notation entry, never from the renderer.",
      severity: "error",
      from: { path: hosts },
      to: { path: reached(layers.dom) },
    },
    {
      name: "no-app-imports-app",
      comment:
        "S3: an app imports no other app; the exceptions are the IDE editor, which the IDE hosts " +
        "(vscode, orca, confluence) mount through its main entry and bundle with its ./esbuild options, " +
        "and an app library the modeler names in modelerSuite.appLibraries, reached by its npm name.",
      severity: "error",
      from: { path: "^apps/([^/]+)/" },
      to: {
        path: reached(layers.apps),
        pathNot: [
          "^apps/$1/",
          ...ideEditorEntries.map(
            (target) =>
              `(^|/)node_modules/${escaped(ideEditor.name)}/${escaped(target.replace(/^\.\//, ""))}$`,
          ),
          ...libraries.map((library) => `(^|/)node_modules/${escaped(library.name)}/`),
        ],
      },
    },
    {
      name: "no-relative-import-across-workspaces",
      comment:
        "S4: a relative import stays in its own workspace; another workspace is reached by its npm " +
        "name and through its exports. The suite's presets in tooling/ belong to no workspace and " +
        "are reached by path, as every modeler's configs reach them.",
      severity: "error",
      from: { path: "^((packages|apps)/[^/]+|e2e)/" },
      to: {
        dependencyTypes: ["local"],
        dependencyTypesNot: ["aliased"],
        pathNot: ["^$1/", "^(\\.\\./)+tooling/[^/]+$"],
      },
    },
  ];
}

/** The folder rules F1, F2 and F4 of docs/architecture/rules.md, for every workspace's src. */
const folderRules = [
  {
    name: "folder-public-api",
    comment: "F1: another folder of the same src is used through its index.ts only.",
    severity: "error",
    from: { path: "^((packages|apps)/[^/]+/src)/([^/]+)/" },
    to: { path: "^$1/[^/]+/", pathNot: ["^$1/$3/", "^$1/[^/]+/index\\.tsx?$"] },
  },
  {
    name: "no-folder-cycle",
    comment: "F2: the graph of folders has no cycle, not only the graph of files.",
    severity: "error",
    scope: "folder",
    from: { path: "^((packages|apps)/[^/]+/src|e2e)/" },
    to: { circular: true },
  },
  testCodeOnlyInTests("^(packages|apps)/[^/]+/src/"),
];

/**
 * F4 for the sources under `src`, a pattern for the paths the config sees: a modeler's config sees
 * every workspace's `src`, a shared package's config its own `^src/`.
 */
function testCodeOnlyInTests(src) {
  return {
    name: "test-code-only-in-tests",
    comment: "F4: production code imports no test, test support or module mock.",
    severity: "error",
    from: { path: src, pathNot: [`${src}testing/`, "\\.(test|spec)\\.tsx?$"] },
    to: {
      path: ["(^|/)(test|test-support|testing|__mocks__)/", "\\.(test|spec)\\.tsx?$"],
      pathNot: "(^|/)node_modules/",
    },
  };
}

/**
 * F3: the layers of one workspace's src, inner first. A folder imports only folders of its own
 * layer or an inner one; `entryOnly` folders are reached from the workspace's src/index.ts alone.
 * A layer is a folder name or a list of folder names that stand side by side.
 */
function layered(workspace, layers, { entryOnly = [] } = {}) {
  const asLists = layers.map((layer) => (Array.isArray(layer) ? layer : [layer]));
  const src = `^${escaped(workspace)}/src/`;
  const rules = asLists.slice(0, -1).map((layer, index) => ({
    name: `layers-of-${workspace.replace(/\//g, "-")}`,
    comment: `F3: in ${workspace}, ${layer.join(", ")} import no outer layer (${asLists
      .slice(index + 1)
      .flat()
      .join(", ")}).`,
    severity: "error",
    from: { path: `${src}${anyOf(layer)}/` },
    to: { path: `${src}${anyOf(asLists.slice(index + 1).flat())}/` },
  }));
  if (entryOnly.length > 0) {
    rules.push({
      name: `entry-only-of-${workspace.replace(/\//g, "-")}`,
      comment: `F3: in ${workspace}, ${entryOnly.join(", ")} is reached from src/index.ts alone.`,
      severity: "error",
      from: { path: src, pathNot: [`${src}index\\.ts$`, `${src}${anyOf(entryOnly)}/`] },
      to: { path: `${src}${anyOf(entryOnly)}/` },
    });
  }
  return { workspace, folders: [...new Set([...asLists.flat(), ...entryOnly])], rules };
}

/**
 * The dependency-cruiser config of a modeler: the DOM boundary (P1), the shell and Confluence
 * boundaries, the operations package's (S8), the suite rules S1 to S4, the folder rules F1, F2 and
 * F4, the layers (F3) each workspace names with `layered`, and the modeler's own rules.
 */
function modelerDependencyCruiserConfig(modelerRoot, modelerRules = {}) {
  const { domFreePackages } = readModelerBoundaries(modelerRoot);
  const domFreeSources = `^packages/(${domFreePackages.join("|")})/src`;
  const layers = modelerRules.layers ?? [];

  const config = {
    forbidden: [
      {
        name: "dom-free-no-diagram-js",
        comment: "DOM-free packages must not import diagram-js / DOM libraries (P1).",
        severity: "error",
        from: { path: domFreeSources },
        to: { path: "node_modules/(diagram-js|tiny-svg|min-dom)" },
      },
      {
        name: "dom-free-no-renderer",
        comment: "DOM-free packages must not depend on the DOM-dependent renderer.",
        severity: "error",
        from: { path: domFreeSources },
        to: { path: "^packages/renderer/src" },
      },
      {
        name: "packages-no-shell",
        comment:
          "No package imports @miragon/modeler-shell; only the apps mount the shell " +
          "(dependency direction of Miragon/modeler-suite#4).",
        severity: "error",
        from: { path: "^packages/[^/]+/src" },
        to: { path: "@miragon/modeler-shell" },
      },
      {
        name: "dom-free-contract-types-only",
        comment:
          "DOM-free packages take only types from @miragon/modeler-api, never runtime code; a " +
          "format package's notation entry (src/notation/) builds the notation's descriptor on the " +
          "contract's merge functions and ModelOutline, which have no dependencies and no DOM.",
        severity: "error",
        from: { path: domFreeSources, pathNot: "^packages/[^/]+/src/notation/" },
        to: { path: "@miragon/modeler-api", dependencyTypesNot: ["type-only"] },
      },
      {
        name: "no-circular",
        comment: "No circular dependencies.",
        severity: "error",
        from: {},
        to: { circular: true },
      },
      ...confluenceRules,
      ...operationsRules,
      ...suiteRules(modelerRoot),
      ...folderRules,
      ...layers.flatMap((layer) => layer.rules),
      ...(modelerRules.forbidden ?? []),
    ],
    options: cruiseOptions,
  };
  // Not part of dependency-cruiser's schema: the guard test reads which folders a layer names.
  Object.defineProperty(config, "layers", {
    value: layers.map(({ workspace, folders }) => ({ workspace, folders })),
  });
  return config;
}

module.exports = {
  anyOf,
  cruiseOptions,
  layered,
  modelerDependencyCruiserConfig,
  modelerWorkspaceNames,
  testCodeOnlyInTests,
};
