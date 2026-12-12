# Business Model Canvas in Confluence

The canvas's notation for the Miragon Modeler for Confluence ([`extensions/confluence`](../../../../extensions/confluence/README.md)), on [`@miragon/modeler-confluence`](../../../../packages/confluence/README.md). A prototype (#724).

- `src/notation.ts`, without DOM: `confluenceNotation`: module key `business-model-canvas`, `.bmc`, the example and `mergeCanvasText`. The module key is part of every model's content type: never rename it.
- `src/canvas-reading.ts`: `CanvasReading`, a model's text read once: the parser's findings and the outline that page exports and agents read.
- `src/editor.ts`: `createConfluenceEditor`, the IDE editor of `business-model-canvas-ide-editor` with its stylesheets.
- `src/harness.ts`: the canvas in the local harness.

```sh
npm run build -w modelers/business-model-canvas/apps/confluence     # harness-build/
npm run harness -w modelers/business-model-canvas/apps/confluence   # http://localhost:5198
```
