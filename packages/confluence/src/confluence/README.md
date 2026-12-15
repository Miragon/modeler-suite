# confluence

Confluence's REST API, the one place that knows its paths, payloads and quirks. Without DOM; it gets a `ConfluenceFetch`, so the Forge frame, a Forge function and the harness use the same code.

- `ConfluenceClient`: a call, its JSON, its error.
- `CustomContentModels` / `CustomContentModel`: a notation's models as custom content (list, create, read, write with the version check, permissions, details, the type without the text).
- `PictureAttachment`: a model's picture as an attachment.
- `ConfluenceSpaces`: a space by its key or by one of its pages.
