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
        "The schema model's ./interactions entry (src/interactions.ts) imports src/types.ts and " +
        "nothing else, which imports nothing: whoever reads which teams an interaction connects " +
        "gets neither zod nor nanoid. `import type` is erased and passes.",
      severity: "error",
      from: { path: "^packages/schema-model/src/(interactions|types)\\.ts$" },
      to: {
        pathNot: "^packages/schema-model/src/(interactions|types)\\.ts$",
        dependencyTypesNot: ["type-only"],
      },
    },
  ],
});
