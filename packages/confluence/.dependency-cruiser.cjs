const {
  anyOf,
  cruiseOptions,
  modelerWorkspaceNames,
  testCodeOnlyInTests,
} = require("../../tooling/dependency-cruiser.cjs");

/**
 * The layers of @miragon/modeler-confluence: `core` innermost, `confluence` (the REST client) on
 * it, then `server` (Forge functions, Node) and `browser` (a Confluence frame) side by side, and
 * `testing` (the local harness) last. A folder is used through its index.ts only.
 */
const otherFolders = (folder) => `^src/(?!${folder}/)[^/]+/`;

module.exports = {
  forbidden: [
    {
      name: "core-is-innermost",
      comment:
        "core imports no other folder of the package, no shell and no DOM library: it runs in " +
        "the Forge functions and in the frames alike.",
      severity: "error",
      from: { path: "^src/core/" },
      to: {
        path: [
          otherFolders("core"),
          "@miragon/modeler-shell",
          "node_modules/(diagram-js|tiny-svg|min-dom)",
        ],
      },
    },
    {
      name: "core-contract-types-only",
      comment: "core takes only types from @miragon/modeler-api.",
      severity: "error",
      from: { path: "^src/core/" },
      to: { path: "@miragon/modeler-api", dependencyTypesNot: ["type-only"] },
    },
    {
      name: "confluence-on-core",
      comment: "confluence (the REST client and its models) imports core only.",
      severity: "error",
      from: { path: "^src/confluence/" },
      to: { path: [`^src/(?!(confluence|core)/)[^/]+/`, "@miragon/modeler-shell"] },
    },
    {
      name: "server-without-browser",
      comment:
        "server runs in the Forge functions (Node): core and confluence only, never browser, " +
        "testing or the shell.",
      severity: "error",
      from: { path: "^src/server/" },
      to: { path: ["^src/(browser|testing|build)/", "@miragon/modeler-shell"] },
    },
    {
      name: "browser-without-server",
      comment: "browser imports core, confluence and the shell, never server or testing.",
      severity: "error",
      from: { path: "^src/browser/" },
      to: { path: "^src/(server|testing|build)/" },
    },
    {
      name: "testing-last",
      comment: "Only testing may import every folder; nothing imports testing.",
      severity: "error",
      from: { path: "^src/", pathNot: "^src/testing/" },
      to: { path: "^src/testing/" },
    },
    {
      name: "folder-public-api",
      comment: "Another folder is used through its index.ts only.",
      severity: "error",
      from: { path: "^src/([^/]+)/" },
      to: {
        path: "^src/[^/]+/",
        pathNot: ["^src/$1/", "^src/[^/]+/index\\.ts$"],
      },
    },
    {
      name: "no-forge",
      comment:
        "The package knows no Forge: the app in extensions/confluence brings it through the ports.",
      severity: "error",
      from: { path: "^src/" },
      to: { path: "@forge/" },
    },
    {
      name: "no-notation",
      comment:
        "The package knows no notation: each modeler's apps/confluence brings its own " +
        "(ConfluenceNotation).",
      severity: "error",
      from: { path: "^src/" },
      to: {
        path: [`(^|/node_modules/)${anyOf(modelerWorkspaceNames())}(/|$)`, "(^|/)modelers/"],
      },
    },
    testCodeOnlyInTests("^src/"),
    {
      name: "no-circular",
      comment: "No circular dependencies.",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "no-folder-cycle",
      comment: "F2: the graph of folders has no cycle, not only the graph of files.",
      severity: "error",
      scope: "folder",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    ...cruiseOptions,
  },
};
