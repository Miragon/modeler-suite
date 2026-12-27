const { cruiseOptions, testCodeOnlyInTests } = require("../../tooling/dependency-cruiser.cjs");

/**
 * The layers of @miragon/modeler-api: the contract (`index.ts` and the merge functions) innermost,
 * the conformance kit (`conformance.ts` and `conformance/`) on it. The package imports nothing
 * from outside itself, so every host and every notation can take it without a dependency.
 */
module.exports = {
  forbidden: [
    {
      name: "contract-without-kit",
      comment: "The contract never imports its conformance kit: hosts take the contract alone.",
      severity: "error",
      from: { path: "^src/", pathNot: "^src/conformance(\\.ts$|/)" },
      to: { path: "^src/conformance(\\.ts$|/)" },
    },
    {
      name: "no-dependencies",
      comment:
        "S6: the contract has no dependencies, neither an npm package nor a Node module: it runs " +
        "in every host and every notation's DOM-free packages.",
      severity: "error",
      from: { path: "^src/" },
      to: { pathNot: "^src/" },
    },
    {
      name: "folder-public-api",
      comment: "F1: another folder is used through its index.ts only.",
      severity: "error",
      from: { path: "^src/([^/]+)/" },
      to: { path: "^src/[^/]+/", pathNot: ["^src/$1/", "^src/[^/]+/index\\.ts$"] },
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
    exclude: { path: "\\.test\\.ts$" },
  },
};
