# Team Topologies in Confluence

The diagram's notation for Miragon Modelers, the Confluence app ([`extensions/confluence`](../../../../extensions/confluence/README.md)), on [`@miragon/modeler-confluence`](../../../../packages/confluence/README.md). A prototype (#724).

- `src/notation.ts`, without DOM: `confluenceNotation`: module key `team-topology`, `.tt`, the example and `mergeTeamTopologiesText`. The module key is part of every model's content type: never rename it.
- `src/topology-reading.ts`: `TopologyReading`, a model's text read once: the parser's findings and the outline that page exports and agents read.
- `src/editor.ts`: `createConfluenceEditor`, the IDE editor of `team-topologies-ide-editor` with its stylesheets.
- `src/harness.ts`: the diagram in the local harness.

```sh
npm run build -w modelers/team-topologies/apps/confluence     # harness-build/
npm run harness -w modelers/team-topologies/apps/confluence   # http://localhost:5198
```

In Confluence's dark mode the diagram stays light: Team Topologies has a light theme only.
