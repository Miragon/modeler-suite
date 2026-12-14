# Value Chain in Confluence

The diagram's notation for Miragon Modelers, the Confluence app ([`extensions/confluence`](../../../../extensions/confluence/README.md)), on [`@miragon/modeler-confluence`](../../../../packages/confluence/README.md). A prototype (#724).

- `src/notation.ts`, without DOM: `confluenceNotation`: module key `value-chain`, `.vc`, the example and `mergeValueChainText`. The module key is part of every model's content type: never rename it.
- `src/value-chain-reading.ts`: `ValueChainReading`, a model's text read once: the parser's findings and the outline that page exports and agents read.
- `src/editor.ts`: `createConfluenceEditor`, the IDE editor of `value-chain-ide-editor` with its stylesheets.
- `src/harness.ts`: the diagram in the local harness.

```sh
npm run build -w modelers/value-chain/apps/confluence     # harness-build/
npm run harness -w modelers/value-chain/apps/confluence   # http://localhost:5198
```
