const { layered, modelerDependencyCruiserConfig } = require("../../tooling/dependency-cruiser.cjs");

module.exports = modelerDependencyCruiserConfig(__dirname, {
  layers: [
    layered(
      "packages/renderer",
      [
        ["theme", "model"],
        "draw",
        [
          "io",
          "modeling",
          "rules",
          "behaviors",
          "hover-tooltip",
          "zorder",
          "read-only",
          "gesture-cancel",
        ],
        ["keyboard", "legend", "chrome", "validation"],
        "label-editing",
        ["connect-handles", "context-pad", "palette"],
        "viewer",
        "collaborative",
      ],
      { entryOnly: ["collaborative"] },
    ),
    layered("packages/operations", ["reading", "engine"]),
  ],
  forbidden: [
    {
      name: "operations-on-the-schema-model",
      comment:
        "@miragon/context-maps-operations takes the schema model alone of its modeler: it reads " +
        "and writes .cm.json, so the CML package is not its business.",
      severity: "error",
      from: { path: "^packages/operations/" },
      to: {
        path: [
          "^packages/(?!(operations|schema-model)/)",
          "(^|/node_modules/)@miragon/context-maps-(?!schema-model(/|$))",
        ],
      },
    },
    {
      name: "operations-reading-entry-on-the-kit-alone",
      comment:
        "The ./reading entry (src/reading.ts and src/reading/ but findings.ts) loads the kit " +
        "alone: a page that lists maps gets neither the schema model nor zod with it. Type-only " +
        "imports are erased and pass.",
      severity: "error",
      from: {
        path: "^packages/operations/src/reading(\\.ts$|/)",
        pathNot: "^packages/operations/src/reading/findings\\.ts$",
      },
      to: {
        path: [
          "^packages/schema-model/",
          "(^|/node_modules/)(@miragon/context-maps-schema-model|zod)(/|$)",
          "^packages/operations/src/(index\\.ts$|engine/|reading/findings\\.ts$)",
        ],
        dependencyTypesNot: ["type-only"],
      },
    },
  ],
});
