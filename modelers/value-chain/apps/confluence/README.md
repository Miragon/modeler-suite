# Value Chain in Confluence

The diagram's notation for Miragon Modelers, the Confluence app ([`extensions/confluence`](../../../../extensions/confluence/README.md)), on [`@miragon/modeler-confluence`](../../../../packages/confluence/README.md). A prototype (#724).

- `src/notation.ts`, without DOM: `confluenceNotation`: module key `value-chain`, `.vc`, the example, the merge, the findings and the outline, all read from `valueChainNotation` of `@miragon/value-chain-schema-model/notation`. The module key is part of every model's content type: never rename it.
- `src/editor.ts`: `createConfluenceEditor`, the IDE editor of `value-chain-ide-editor` with its stylesheets.
- `src/harness.ts`: the diagram in the local harness.

```sh
npm run build -w modelers/value-chain/apps/confluence     # harness-build/
npm run harness -w modelers/value-chain/apps/confluence   # http://localhost:5198
```
