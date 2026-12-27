const { layered, modelerDependencyCruiserConfig } = require("../../tooling/dependency-cruiser.cjs");

module.exports = modelerDependencyCruiserConfig(__dirname, {
  layers: [
    layered("packages/dsl", ["syntax", "semantic", "edit", "notation"]),
    layered(
      "packages/renderer",
      [
        "engine",
        "document",
        "model",
        "theme",
        "geometry",
        "draw",
        "legend",
        "scene",
        ["read-only", "gestures", "io"],
        "reconcile",
        "views",
        "modeling",
        "rules",
        "label-editing",
        "navigation",
        ["keyboard", "inspector"],
        "context-pad",
        "frame-preview",
        "palette",
        "menu",
        "viewer",
        "collaborative",
      ],
      { entryOnly: ["collaborative"] },
    ),
  ],
});
