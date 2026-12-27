# Context Maps in Confluence

The map's notation for Miragon Modelers, the Confluence app ([`extensions/confluence`](../../../../extensions/confluence/README.md)), on [`@miragon/modeler-confluence`](../../../../packages/confluence/README.md). A prototype (#724).

- `src/notation.ts`, without DOM: `confluenceNotation`: module key `context-map` and what `contextMapsNotation` of `@miragon/context-maps-schema-model/notation` gives (the names, `.cm`, the example, the merge and the outline that page exports and agents read). An agent's save is refused for what the schema refuses and for a relationship to a context that is not on the map. The module key is part of every model's content type: never rename it.
- `src/editor.ts`: `createConfluenceEditor`, the IDE editor of `context-maps-ide-editor` with its stylesheets.
- `src/harness.ts`: the map in the local harness.

```sh
npm run build -w modelers/context-maps/apps/confluence     # harness-build/
npm run harness -w modelers/context-maps/apps/confluence   # http://localhost:5198
```
