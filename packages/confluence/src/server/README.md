# server

What Forge functions run, without DOM. Export `./server` of the package.

- `ModelTools`: the MCP tools for every notation: list models, get one as text with its outline, save an edited text. `ModelToolsPlatform` is what they need of Forge. They refuse custom content of another app, or of another environment of this one, before reading its text.
- `PageExport`: a macro's model in a page's PDF and Word export: its picture and its outline, for a model of this app and of the page's own space only.
- `AdfDocument`: the Atlassian document the export returns, built block by block.
