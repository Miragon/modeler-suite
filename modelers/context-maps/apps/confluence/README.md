# Context Maps in Confluence

The map's notation for Miragon Modelers, the Confluence app ([`extensions/confluence`](../../../../extensions/confluence/README.md)), on [`@miragon/modeler-confluence`](../../../../packages/confluence/README.md). A prototype (#724).

- `src/notation.ts`, without DOM: `confluenceNotation`: module key `context-map`, `.cm`, the example and `mergeContextMapText`. The module key is part of every model's content type: never rename it.
- `src/context-map-reading.ts`: `ContextMapReading`, a model's text read once: the parser's findings and the outline that page exports and agents read.
- `src/editor.ts`: `createConfluenceEditor`, the IDE editor of `context-maps-ide-editor` with its stylesheets.
- `src/harness.ts`: the map in the local harness.

```sh
npm run build -w modelers/context-maps/apps/confluence     # harness-build/
npm run harness -w modelers/context-maps/apps/confluence   # http://localhost:5198
```
