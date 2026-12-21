const { layered, modelerDependencyCruiserConfig } = require("../../tooling/dependency-cruiser.cjs");

module.exports = modelerDependencyCruiserConfig(__dirname, {
  layers: [
    layered(
      "packages/renderer",
      [
        ["theme", "model"],
        "view-options",
        "draw",
        "elements",
        ["board-bounds", "io", "modeling", "ordering", "read-only", "resize", "rules", "snapping"],
        ["gesture", "keyboard"],
        ["color-picker", "lasso", "popup", "vocabulary"],
        ["append", "attach", "draw-tool", "label-editing"],
        ["context-pad", "palette"],
        ["aggregates", "board-menu"],
        "viewer",
        "collaborative",
      ],
      { entryOnly: ["collaborative"] },
    ),
  ],
});
