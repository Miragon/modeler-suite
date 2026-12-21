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
  ],
});
