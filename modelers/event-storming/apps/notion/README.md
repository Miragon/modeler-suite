# Event Storming as a Notion custom block (spike)

A spike, not a product: the Event Storming board editor (`event-storming-ide-editor`) inside a
[Notion custom block](https://developers.notion.com/custom-blocks/overview). The board is the
`.storm` text of a row in a Notion database, in a text property the block reads, subscribes to and
writes back. Another person's edit is imported on the fly; one that meets unwritten canvas edits is
merged with `mergeStormText`.

- `src/index.ts`: the Worker that declares the block, its `boards` data source (`Name`,
  `Board (.storm)`) and its grants.
- `blocks/board/`: the block's frontend. `notion-editor-host.ts` is the `IdeEditorHost` for Notion,
  `row-document-sync.ts` keeps the canvas and the row in step, `board-row.ts` finds the row (the
  page the block sits on when it is a row of the bound database, else the database's first row).

## Run it locally

Needs the Notion CLI (`npm install -g ntn`). From this folder:

```sh
mkdir -p node_modules            # the dev shell insists on one; the suite hoists its packages to the root
ntn workers customblocks dev     # sample rows from data/worker_boards.json
```

## Deploy it

Custom blocks are a beta on Business and Enterprise workspaces. `ntn login`, then
`ntn workers availability --json` must report `customBlocksAvailability: "enabled"`.

```sh
ntn workers deploy --name event-storming-board
ntn workers customblocks make --key eventStormingBoard --target <a row page of the boards database>
```

Bind the block's **Event Storming boards** data source to a database with a title and a text
property, then open one of its rows.
