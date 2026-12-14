# browser

A modeler's editor in a Confluence frame. Export `.` of the package.

- `ConfluenceEditorHost`: Confluence as an `IdeEditorHost` of `@miragon/modeler-shell`, on `ModelSync`.
- `ModelFrame`: a notation's IDE editor mounted on a model's repository, keeping its picture; `flush()` saves a pending edit before the frame leaves its model.
- `FrameStorage`: the modeler's preferences in the frame's storage.
- `ModelLibrary`: every notation's models in a space, as Confluence lists its own content (search, a tab per notation, a "Create" menu, a table), for the space page.
- `ModelChooser`: one notation's models in a space to choose from, with their pictures as they come into view, and its "New" form, for the macro settings.
- `ConfluenceEditor`, `ConfluenceEditorFactory`, `EditorPlatform`: what a notation's `./editor` exports, and what the frame offers it.
- `editor-page/`: the frame's HTML and CSS around the editor bundle.
