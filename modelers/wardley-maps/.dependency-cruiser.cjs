const { layered, modelerDependencyCruiserConfig } = require("../../tooling/dependency-cruiser.cjs");

module.exports = modelerDependencyCruiserConfig(__dirname, {
  layers: [
    layered(
      "packages/renderer",
      [
        ["theme", "a11y", "appearance", "model", "free-rect", "read-only"],
        "layout",
        "draw",
        "elements",
        ["io", "ordering", "rules", "snapping"],
        ["live-preview", "pan-constraint"],
        ["interaction", "modeling"],
        ["append", "lasso", "pipeline"],
        "evolution-constraint",
        [
          "color-picker",
          "draw-tool",
          "evolve",
          "label-drag",
          "label-editing",
          "map-resize",
          "popup",
        ],
        ["link-editing", "palette"],
        "context-pad",
        "explore",
        "keyboard",
        "viewer",
        "map-menu",
        "collaborative",
      ],
      { entryOnly: ["collaborative"] },
    ),
  ],
});
