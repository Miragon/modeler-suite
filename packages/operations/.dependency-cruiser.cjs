const {
  anyOf,
  cruiseOptions,
  modelerWorkspaceNames,
  testCodeOnlyInTests,
} = require("../../tooling/dependency-cruiser.cjs");

/**
 * The boundaries of @miragon/modeler-operations, the kit every modeler's operations package builds
 * on. Its folders stand in layers, core innermost, kit and reading on it, conformance last, each
 * reached through its index.ts. It knows no notation and nothing of designIQ; its root entry (src/index.ts and src/core,
 * src/kit, src/reading) runs anywhere, and only ./conformance (src/conformance.ts and
 * src/conformance) is Node's.
 */
const rootEntry = { path: "^src/", pathNot: "^src/conformance(/|\\.ts$)" };

module.exports = {
  forbidden: [
    {
      name: "no-notation",
      comment:
        "The kit knows no notation: an operations package brings its notation to the kit, as " +
        "the subject of the engine checks, never the other way round. No modeler's package or " +
        "app, no path into modelers/, no BPMN or DMN library.",
      severity: "error",
      from: { path: "^(src|test)/" },
      to: {
        path: [
          `(^|/node_modules/)${anyOf(modelerWorkspaceNames())}(/|$)`,
          "(^|/)modelers/",
          "(^|/node_modules/)(@miragon/(bpmn|dmn)-[^/]+|bpmn-moddle|dmn-moddle|bpmn-js|dmn-js)(/|$)",
        ],
      },
    },
    {
      name: "no-designiq",
      comment:
        "Dependencies run from designIQ to the suite, never back (design-iq ADR 0011): nothing " +
        "here imports @designiq/* or designIQ's packages published under @miragon.",
      severity: "error",
      from: { path: "^(src|test)/" },
      to: { path: "(^|/node_modules/)(@designiq/|@miragon/design-iq-)" },
    },
    {
      name: "no-dom",
      comment:
        "The kit draws nothing: it ports diagram-js's routes (src/kit/manhattan.ts) because an " +
        "engine may not load a DOM library, so no diagram-js, tiny-svg, min-dom, React or shell.",
      severity: "error",
      from: { path: "^src/" },
      to: {
        path: "(^|/node_modules/)(diagram-js|tiny-svg|min-dom|react|react-dom|@xyflow/react|@miragon/modeler-shell)(/|$)",
      },
    },
    {
      name: "root-entry-runs-anywhere",
      comment:
        "The root entry imports no Node builtin: a host runs it in a worker, a browser or an MCP " +
        "App widget. Type-only imports are erased and pass.",
      severity: "error",
      from: rootEntry,
      to: { dependencyTypes: ["core"], dependencyTypesNot: ["type-only"] },
    },
    {
      name: "root-entry-without-conformance",
      comment:
        "The conformance kit builds on the kit; the root entry never imports it, so it carries " +
        "no node:assert and no toy engine.",
      severity: "error",
      from: rootEntry,
      to: { path: "^src/conformance(/|\\.ts$)" },
    },
    {
      name: "geometry-imports-nothing",
      comment:
        "test/geometry.test.ts runs src/kit/geometry.ts from its source in a child process, " +
        "by Node's type stripping, which maps no .js specifier to its .ts file: an import there " +
        "would fail only those cases, with the child's error.",
      severity: "error",
      from: { path: "^src/kit/geometry\\.ts$" },
      to: { path: ".+" },
    },
    {
      name: "folder-public-api",
      comment: "F1: another folder is used through its index.ts only.",
      severity: "error",
      from: { path: "^src/([^/]+)/" },
      to: { path: "^src/[^/]+/", pathNot: ["^src/$1/", "^src/[^/]+/index\\.ts$"] },
    },
    {
      name: "layers-core-innermost",
      comment:
        "F3: core (the contract, the catalog text, the dropped fields) imports no other folder.",
      severity: "error",
      from: { path: "^src/core/" },
      to: { path: "^src/[^/]+/", pathNot: "^src/core/" },
    },
    {
      name: "layers-kit-and-reading-on-core",
      comment: "F3: kit and reading stand side by side on core; conformance builds on them.",
      severity: "error",
      from: { path: "^src/(kit|reading)/" },
      to: { path: "^src/[^/]+/", pathNot: ["^src/$1/", "^src/core/"] },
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
  options: cruiseOptions,
};
