const {
  anyOf,
  cruiseOptions,
  modelerWorkspaceNames,
  testCodeOnlyInTests,
} = require("../../tooling/dependency-cruiser.cjs");

/**
 * The layers of @miragon/modeler-diagram-js: `support`, `shortcuts` and `contract` innermost and
 * side by side, `keys`, `edit-lock`, `property-command` and `context-pad` on them, `palette` last. A folder is
 * used through its index.ts only. The kit takes only types from the contract and knows neither
 * the shell nor a modeler (S5).
 */
const INNER = ["support", "shortcuts", "contract"];
const MIDDLE = ["keys", "edit-lock", "property-command", "context-pad"];
const OUTER = ["palette"];
const folders = (names) => `^src/${anyOf(names)}/`;

module.exports = {
  forbidden: [
    {
      name: "layers-inner",
      comment: "F3: support, shortcuts and contract import no other folder of the kit.",
      severity: "error",
      from: { path: "^src/([^/]+)/", pathNot: `^src/(?!${anyOf(INNER)}/)` },
      to: { path: "^src/[^/]+/", pathNot: ["^src/$1/"] },
    },
    {
      name: "layers-middle",
      comment: "F3: keys, edit-lock, property-command and context-pad import the inner layer only.",
      severity: "error",
      from: { path: folders(MIDDLE) },
      to: { path: folders(OUTER) },
    },
    {
      name: "folder-public-api",
      comment: "F1: another folder is used through its index.ts only.",
      severity: "error",
      from: { path: "^src/([^/]+)/" },
      to: { path: "^src/[^/]+/", pathNot: ["^src/$1/", "^src/[^/]+/index\\.ts$"] },
    },
    {
      name: "no-shell",
      comment: "S5: the kit never imports the shell; a renderer takes the kit, the apps the shell.",
      severity: "error",
      from: { path: "^src/" },
      to: { path: "@miragon/modeler-shell" },
    },
    {
      name: "no-modeler",
      comment: "S5: the kit knows no notation; every modeler builds on it, never the other way.",
      severity: "error",
      from: { path: "^src/" },
      to: {
        path: [`(^|/node_modules/)${anyOf(modelerWorkspaceNames())}(/|$)`, "(^|/)modelers/"],
      },
    },
    {
      name: "contract-types-only",
      comment: "S5: the kit takes only types from @miragon/modeler-api.",
      severity: "error",
      from: { path: "^src/" },
      to: { path: "@miragon/modeler-api", dependencyTypesNot: ["type-only"] },
    },
    {
      name: "peers-only",
      comment:
        "S5: besides the contract's types the kit imports only its peers diagram-js and didi, so " +
        "a host dedupes them against its own copy.",
      severity: "error",
      from: { path: "^src/" },
      to: {
        dependencyTypesNot: ["local", "type-only"],
        pathNot: ["(^|/)node_modules/(diagram-js|didi|@miragon/modeler-api)/"],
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
