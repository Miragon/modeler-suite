const { layered, modelerDependencyCruiserConfig } = require("../../tooling/dependency-cruiser.cjs");

module.exports = modelerDependencyCruiserConfig(__dirname, {
  layers: [
    layered(
      "packages/renderer",
      [
        ["types", "theme", "model", "appearance", "diagram-menu", "gesture", "read-only"],
        "draw",
        ["bounds", "connect", "copy-paste", "keyboard", "modeling", "ordering", "resize"],
        ["append", "io", "label-editing", "popup", "rules"],
        ["context-pad", "palette"],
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
        "@miragon/value-chain-operations takes the schema model alone of its modeler: it edits the " +
        "text of a .vc.json file, so the canvas is not its business.",
      severity: "error",
      from: { path: "^packages/operations/" },
      to: {
        path: [
          "^packages/(?!(operations|schema-model)/)",
          "(^|/node_modules/)@miragon/value-chain-(?!schema-model(/|$))",
        ],
      },
    },
    {
      name: "operations-reading-entries-without-the-engine",
      comment:
        "The entries ./reading and ./findings (src/reading.ts, src/findings.ts and src/reading/) " +
        "load the engine through no file of src, and import no zod themselves: a page that lists " +
        "chains and a validator that checks them edit none. `import type` is erased and passes.",
      severity: "error",
      from: { path: "^packages/operations/src/(findings\\.ts$|reading(\\.ts$|/))" },
      to: {
        path: ["(^|/node_modules/)zod(/|$)", "^packages/operations/src/(?!reading/)"],
        dependencyTypesNot: ["type-only"],
      },
    },
    {
      name: "operations-reading-entry-on-the-kit-alone",
      comment:
        "The ./reading entry (src/reading.ts and src/reading/ but findings.ts) loads the kit " +
        "alone: a page that lists chains gets neither the schema model nor the zod it brings. The " +
        "findings need both and are the ./findings entry's. `import type` is erased and passes.",
      severity: "error",
      from: {
        path: "^packages/operations/src/reading(\\.ts$|/)",
        pathNot: "^packages/operations/src/reading/findings\\.ts$",
      },
      to: {
        path: [
          "^packages/schema-model/",
          "(^|/node_modules/)@miragon/value-chain-schema-model(/|$)",
          "^packages/operations/src/reading/findings\\.ts$",
        ],
        dependencyTypesNot: ["type-only"],
      },
    },
  ],
});
