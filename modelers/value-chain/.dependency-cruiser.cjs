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
  ],
});
