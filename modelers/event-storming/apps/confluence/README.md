# Event Storming in Confluence

The board's notation for Miragon Modelers, the Confluence app ([`extensions/confluence`](../../../../extensions/confluence/README.md)), on [`@miragon/modeler-confluence`](../../../../packages/confluence/README.md). A prototype (#724).

- `src/notation.ts`, without DOM: `confluenceNotation`: module key `event-storming-board` and the notation's descriptor, `eventStormingNotation` of `@miragon/event-storming-dsl/notation` (names, `.storm`, the example, the merge, the findings, the outline). The module key is part of every model's content type: never rename it.
- `src/editor.ts`: `createConfluenceEditor`, the board's IDE editor (`boardEditor`) with its stylesheets.
- `src/harness.ts`: the board in the local harness.

```sh
npm run build -w modelers/event-storming/apps/confluence     # harness-build/
npm run harness -w modelers/event-storming/apps/confluence   # http://localhost:5198
```

In Confluence's dark mode the board stays light: Event Storming has a light theme only.
