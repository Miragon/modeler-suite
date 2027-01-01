const { layered, modelerDependencyCruiserConfig } = require("../../tooling/dependency-cruiser.cjs");

module.exports = modelerDependencyCruiserConfig(__dirname, {
  layers: [
    layered(
      "packages/renderer",
      [
        "theme",
        [
          "palette",
          "context-pad",
          "keyboard",
          "label-editor",
          "typography",
          "diagram-menu",
          "dialogs",
        ],
        ["story-properties", "story-icons", "replay"],
        "collaborative",
      ],
      {
        entryOnly: ["collaborative"],
      },
    ),
  ],
  forbidden: [
    {
      name: "dom-free-no-egon-core",
      comment:
        "The schema model reads and writes EGN text without the editor: egon-core draws on " +
        "diagram-js and the DOM, so only the renderer and the apps import it. Its document entry " +
        "(egon-core/document) needs neither and is the schema model's to take.",
      severity: "error",
      from: { path: "^packages/schema-model/src" },
      to: {
        path: "node_modules/egon-core/",
        pathNot: "node_modules/egon-core/dist/document\\.(js|d\\.ts)$",
      },
    },
  ],
});
