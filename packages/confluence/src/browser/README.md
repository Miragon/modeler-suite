# browser

A modeler's editor in a Confluence frame. Export `.` of the package.

- `ConfluenceEditorHost`: Confluence as an `IdeEditorHost` of `@miragon/modeler-shell`, on `ModelSync`.
- `ModelFrame`: a notation's IDE editor mounted on a model's repository, keeping its picture.
- `FrameStorage`: the modeler's preferences in the frame's storage.
- `ModelChooser`: one notation's models in a space and its "New" form, rendered into a container (a section of the space page, the macro settings).
- `ConfluenceEditor`, `ConfluenceEditorFactory`, `EditorPlatform`: what a notation's `./editor` exports, and what the frame offers it.
- `editor-page/`: the frame's HTML and CSS around the editor bundle.
