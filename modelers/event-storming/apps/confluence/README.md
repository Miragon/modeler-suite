# Event Storming in Confluence (prototype)

An exploration, not a product: the Event Storming board as a Confluence Cloud macro on Atlassian Forge. The board is stored as a `.storm` file attached to the page, so it stays a plain text file that Confluence versions, exports and backs up, and that an agent can read through Atlassian's MCP server.

## How it fits the suite

Confluence is one more host of the board's IDE editor, next to VS Code and Orca: `mountIdeEditor(confluenceEditorHost(…), boardEditor)`. Nothing in the modeler's packages changes.

| File                            | What                                                                                                                   |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `src/confluence-bridge.ts`      | The port: what the board needs of Confluence (macro location, REST call, flag)                                         |
| `src/board-attachment.ts`       | The page's `.storm` attachment over Confluence's REST API (list, download, upload)                                     |
| `src/board-sync.ts`             | Canvas ↔ attachment: debounced upload, attachment version as base, `mergeStormText` for writes from elsewhere, polling |
| `src/confluence-editor-host.ts` | The `IdeEditorHost`: shell on the `ide` host, Confluence's light/dark mode, flags, downloads                           |
| `src/harness/main.ts`           | The fake bridge: REST calls to the local harness server                                                                |
| `forge/`                        | The macro app: `manifest.yml` and the entry on `@forge/bridge`, its own npm project                                    |
| `forge-board/`                  | Spike: the board as custom content of its own, like a whiteboard, as a second app next to the macro app                |
| `src/board-store.ts`            | The storage port both apps share; `board-attachment.ts` and `board-custom-content.ts` are its two stores               |
| `harness/`                      | The local stand-in for Confluence: a fake page and the attachment API, with a Dockerfile                               |

`forge/` is a separate npm project on purpose: `@forge/bridge` brings Atlaskit and React 18, which would replace the board's React 19 at the root of the suite's lockfile. Its `package.json` pins Node 24.22.3 through Volta, which the Forge CLI 16 needs.

## Run it locally, without Atlassian

```sh
npm run build -w modelers/event-storming/apps/confluence
npm run harness -w modelers/event-storming/apps/confluence      # http://localhost:5198
npm run harness:docker -w modelers/event-storming/apps/confluence  # the same in a container
```

The fake page shows the page's attachments with their versions, and uploads a version "as someone else" to watch it merge into the board. `?page=…&macro=…&theme=dark` choose the page, the macro and the mode. Saved boards are under `harness/data/<page>/<file>.v<n>`.

Unit tests of the sync: `npx vitest run --project=unit apps/confluence` in `modelers/event-storming`.

## Run it in Confluence Cloud

Needs an Atlassian account, a Confluence Cloud developer site (go.atlassian.com/cloud-dev) and `forge login` with a scoped API token. In `forge/`:

```sh
npm install
npm run forge -- register        # writes the app id into manifest.yml
npm run build
npm run forge -- deploy
npm run forge -- install         # pick Confluence and the developer site
npm run forge -- tunnel          # optional: serve the editor from this machine
```

Then insert the macro "Event Storming board" on a page.

## What the spike on a real site found (2026-12-11)

- Confluence Cloud has removed v1's content and attachment listing endpoints (HTTP 410). The macro lists with v2 (`GET /wiki/api/v2/pages/{id}/attachments`, scope `read:attachment:confluence`) and still uploads with v1 (`PUT /wiki/rest/api/content/{id}/child/attachment`), as v2 has no upload. Uploading from Forge's Custom UI works.
- A download without `?version=` can answer with the previous content right after an upload, and the listing lags behind an upload. So the macro downloads exact versions and, since versions have no gaps, finds a version written between its check and its upload by the number its upload got.
- Confluence rate-limits a user's requests (HTTP 429). Polling every few seconds per open board hits it; the macro checks every 15 s and backs off. Live collaboration needs Forge Realtime instead of polling.
- Forge's iframe resizer sets `height: auto` on `<html>` and `<body>`, so the board's root takes the macro's height. Full screen is the last button of the shell's zoom panel (`ShellOptions.fullScreen`): it opens the same resource in a Forge `Modal` (`size: "max"`), where the same button uploads a pending edit and closes the modal.
- Every scope change is a major version that each site has to accept again (`forge deploy --approve MAJOR_VERSION_RULE`, `forge install --upgrade`).
- `forge deploy` reports the app as eligible for "Runs on Atlassian".

## Macro or board of its own (spike, 2026-12-11)

`forge-board/` is a second Forge app on the same site, so both ways can be compared side by side. Its space page "Event Storming boards" (Space apps in the sidebar) lists the boards of the space and creates one; a board opens at `/wiki/display/<space>/customcontent/<id>` and fills the content area.

|                        | Macro (`forge/`)                                                                        | Board of its own (`forge-board/`)                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Where the board lives  | in a page, between its text                                                             | as content of its own, its own URL, like a whiteboard                                                                               |
| How one gets there     | insert the macro on a page                                                              | Space apps → "Event Storming boards" → create or open                                                                               |
| Stored as              | the page's `.storm` attachment                                                          | the `.storm` text in the custom content's `raw` body                                                                                |
| Concurrent writes      | no conditional upload: an overwritten version is found after the upload and merged back | a write on a stale version is refused (HTTP 400 "Version must be incremented … Current Version", not the documented 409) and merged |
| Search                 | the attachment's text is found                                                          | found by type and by text                                                                                                           |
| Page tree              | the page is in it                                                                       | not in it, only through the space app                                                                                               |
| Atlassian's MCP server | attachment tools read the `.storm` file                                                 | no custom content tool; the text would have to be attached as well                                                                  |
| Full screen            | zoom panel button, Forge modal                                                          | none: the board fills the content area, with Confluence's margins (`confluence:customContent` has no `layout: blank`)               |

The board app also has a macro, "Event Storming board" (embed): its settings pick a board of the page's space or create one, and the macro keeps only the board's id. The same board is then open in the page (with full screen) and in its own view (without), on as many pages as embed it, all through Confluence's version check; the space page lists every board. Two apps on one site show two macros of the same name in the editor's `/` menu: the product is one app.

Edge to edge with Confluence's sidebar, as Atlassian's own whiteboards are drawn, is not open to apps: `confluence:customContent` has no `layout: blank` (`forge lint` refuses it), and an app frame cannot reach the content column's padding. `global:fullPage` (Preview) was tried and dropped: it is edge to edge, but without Confluence's header and sidebar.

## Known gaps

- A conflict that cannot be merged shows Confluence's version and drops the user's edit, with a flag.
- One attachment per macro, named after the macro's id; a copied page copies both.
- No read-only view for readers, no PDF export picture yet.
