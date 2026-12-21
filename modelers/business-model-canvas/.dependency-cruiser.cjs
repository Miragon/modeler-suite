const { layered, modelerDependencyCruiserConfig } = require("../../tooling/dependency-cruiser.cjs");

module.exports = modelerDependencyCruiserConfig(__dirname, {
  layers: [
    layered(
      "packages/renderer",
      [
        ["menu", "model", "theme"],
        "draw",
        "canvas-frame",
        ["host-launcher", "io", "modeling", "read-only", "rules"],
        ["dialogs", "drop-feedback", "gestures", "label-editing", "legend"],
        ["canvas-header", "context-pad", "keyboard", "notes-panel", "palette"],
        "viewer",
        "collaborative",
      ],
      { entryOnly: ["collaborative"] },
    ),
  ],
});
