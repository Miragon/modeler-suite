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

function modelerDependencyCruiserConfig(modelerRoot, modelerRules = {}) {
  const { domFreePackages } = readModelerBoundaries(modelerRoot);
  const domFreeSources = `^packages/(${domFreePackages.join("|")})/src`;

  return {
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
        comment: "DOM-free packages take only types from @miragon/modeler-api, never runtime code.",
        severity: "error",
        from: { path: domFreeSources },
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
      ...(modelerRules.forbidden ?? []),
    ],
    options: cruiseOptions,
  };
}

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

module.exports = {
  anyOf,
  cruiseOptions,
  modelerDependencyCruiserConfig,
  modelerWorkspaceNames,
  testCodeOnlyInTests,
};
