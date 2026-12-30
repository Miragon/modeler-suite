const { layered, modelerDependencyCruiserConfig } = require("../../tooling/dependency-cruiser.cjs");

module.exports = modelerDependencyCruiserConfig(__dirname, {
  layers: [
    layered(
      "packages/renderer",
      [
        ["theme", "model", "read-only"],
        "draw",
        [
          "behaviors",
          "chrome",
          "copy-paste",
          "io",
          "keyboard",
          "legend",
          "modeling",
          "rules",
          "zorder",
        ],
        "label-editing",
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
      name: "libraries-no-ui",
      comment: "schema-model and renderer stay React-free: they must not depend on the ui package.",
      severity: "error",
      from: { path: "^packages/(schema-model|renderer)/" },
      to: { path: "^packages/ui/" },
    },
    {
      name: "ui-no-apps",
      comment: "The shared ui package is host-agnostic: it must not import from an app.",
      severity: "error",
      from: { path: "^packages/ui/" },
      to: { path: "^apps/" },
    },
    {
      name: "interactions-entry-on-the-types-alone",
      comment:
        "The schema model's ./interactions entry (src/interactions.ts, with canvas-teams.ts and " +
        "lane-stacks.ts beside it) imports src/types.ts and nothing else, which imports nothing: " +
        "whoever reads which teams an interaction connects gets neither zod nor nanoid. " +
        "`import type` is erased and passes.",
      severity: "error",
      from: {
        path: "^packages/schema-model/src/(canvas-teams|interactions|lane-stacks|types)\\.ts$",
      },
      to: {
        pathNot: "^packages/schema-model/src/(canvas-teams|interactions|lane-stacks|types)\\.ts$",
        dependencyTypesNot: ["type-only"],
      },
    },
    {
      name: "operations-on-the-schema-model",
      comment:
        "@miragon/team-topologies-operations takes the schema model alone of its modeler: it edits " +
        "the text of a .tt file, so the canvas is not its business.",
      severity: "error",
      from: { path: "^packages/operations/" },
      to: {
        path: [
          "^packages/(?!(operations|schema-model)/)",
          "(^|/node_modules/)@miragon/team-topologies-(?!schema-model(/|$))",
        ],
      },
    },
    {
      name: "operations-reading-entries-without-the-engine",
      comment:
        "The entries ./reading and ./findings (src/reading.ts, src/findings.ts and src/reading/) " +
        "load the engine through no file of src, and import no zod themselves: a page that lists " +
        "topologies and a validator that checks them edit none. `import type` is erased and passes.",
      severity: "error",
      from: { path: "^packages/operations/src/(findings\\.ts$|reading(\\.ts$|/))" },
      to: {
        path: ["(^|/node_modules/)zod(/|$)", "^packages/operations/src/(?!reading/)"],
        dependencyTypesNot: ["type-only"],
      },
    },
    {
      name: "operations-reading-entry-on-the-kit-and-the-interactions",
      comment:
        "The ./reading entry (src/reading.ts and src/reading/ but findings.ts) loads the kit and, " +
        "of the schema model, ./interactions alone, which names the teams an interaction connects " +
        "and imports the types alone: a page that lists topologies gets neither zod nor what the " +
        "schema model brings besides (nanoid, jsonc-parser). The findings need the whole schema " +
        "model and are the ./findings entry's. `import type` is erased and passes.",
      severity: "error",
      from: {
        path: "^packages/operations/src/reading(\\.ts$|/)",
        pathNot: "^packages/operations/src/reading/findings\\.ts$",
      },
      to: {
        path: [
          "^packages/schema-model/(?!(src|dist)/interactions\\.)",
          "(^|/node_modules/)@miragon/team-topologies-schema-model(?!/interactions$)(/|$)",
          // both lie in the modeler's own node_modules, so the path has no slash before it
          "(^|(^|/)node_modules/)(nanoid|jsonc-parser)(/|$)",
          "^packages/operations/src/reading/findings\\.ts$",
        ],
        dependencyTypesNot: ["type-only"],
      },
    },
  ],
});
