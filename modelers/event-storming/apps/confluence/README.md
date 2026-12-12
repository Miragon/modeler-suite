# Event Storming in Confluence (prototype)

An exploration, not a product: the Event Storming board in Confluence Cloud as one Atlassian Forge app. A board is content of its own, like a whiteboard, with its `.storm` text in the body of a custom content; a macro embeds a board in any page of its space.

## What the app has

| Module                                            | Where it shows                                  | What it does                                                                                                                                   |
| ------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `confluence:customContent` "Event Storming board" | `/wiki/display/<space>/customcontent/<id>`      | the board's own view: the editor in Confluence's content area                                                                                  |
| `confluence:spacePage` "Event Storming boards"    | the space sidebar, under Space apps             | lists the boards of the space and creates one with the example in it                                                                           |
| `macro` "Event Storming board"                    | any page, through the editor's `/` menu         | its settings pick a board of the page's space or create one; the macro keeps only the board's id. Full screen opens the board in a Forge modal |
| `adfExport` of the macro                          | the page's PDF and Word export, page history    | the board's picture, then its title with a link, its timeline and its aggregates as text                                                       |
| `rovo:mcp` "Event Storming boards" (Preview)      | Rovo Studio and MCP clients such as Claude Code | three tools: list the boards a user may read, get one as `.storm` text with its aggregates, and save an edited text                            |

The same board can be open in its own view and on several pages at once; every write goes through Confluence's version check. Each saved version is announced through Forge Realtime, so the board's other open copies show it within seconds; every open board still checks every 60 s in case an announcement was missed. A user who may only read the board (no `update` among the custom content's operations) gets a locked canvas.

## How it fits the suite

Confluence is one more host of the board's IDE editor, next to VS Code and Orca: `mountIdeEditor(confluenceEditorHost(…), boardEditor)`. Nothing in the modeler's packages changes.

| File                            | What                                                                                                                                           |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/board-store.ts`            | The storage port: read a board, its current version, write the next version (or `VersionConflictError`)                                        |
| `src/board-custom-content.ts`   | The store on Confluence's custom content API (`/wiki/api/v2/custom-content/{id}`, raw body)                                                    |
| `src/board-sync.ts`             | Canvas ↔ store: debounced writes, Confluence's version as base, `mergeStormText` for writes from elsewhere, polling                            |
| `src/board-signal.ts`           | The realtime port: announce a saved version, hear the others' (Forge Realtime; a `BroadcastChannel` in the harness)                            |
| `src/agent-save.ts`             | An agent's save: parser findings save nothing, a version written since the agent's base is merged in, a refused merge returns the current text |
| `src/board-preview.ts`          | The board's picture for exports: rendered with the editor's PNG export once the saves have settled, kept as the attachment `board-preview.png` |
| `src/confluence-editor-host.ts` | The `IdeEditorHost`: shell on the `ide` host, Confluence's light/dark mode, flags, downloads                                                   |
| `src/confluence-bridge.ts`      | What the board needs of Confluence: a REST call as the user, a flag                                                                            |
| `src/harness/main.ts`           | The fake bridge: REST calls to the local harness server                                                                                        |
| `forge/`                        | The Forge app: `manifest.yml`, the editor entry, the space page and the macro's board picker                                                   |
| `forge/backend/`                | The app's functions: the page export and the MCP tools, bundled into `forge/src/generated/` by `forge/build.mjs`                               |
| `harness/`                      | The local stand-in for Confluence: a fake page and the custom content API, with a Dockerfile                                                   |

`forge/` is a separate npm project on purpose: `@forge/bridge` brings Atlaskit and React 18, which would replace the board's React 19 at the root of the suite's lockfile. Its `package.json` pins Node 24.22.3 through Volta, which the Forge CLI 16 needs.

## Run it locally, without Atlassian

```sh
npm run build -w modelers/event-storming/apps/confluence
npm run harness -w modelers/event-storming/apps/confluence         # http://localhost:5198
npm run harness:docker -w modelers/event-storming/apps/confluence  # the same in a container
```

The fake page shows the board's current version and writes the next version "as someone else" to watch it merge into the board; the zoom panel's full screen button opens the same editor over the page, as Forge's modal does. `?board=…&theme=dark` choose the board and the mode; a board id that starts with `readonly-` is one the harness user may only read. Two tabs on the same board show each other's changes at once, as Forge Realtime does in Confluence. A flag's button (such as "Restore my edit") is drawn on the fake page. Versions are kept as `harness/data/<board>.v<n>`.

Unit tests of the sync: `npx vitest run --project=unit apps/confluence` in `modelers/event-storming`.

## Run it in Confluence Cloud

Needs an Atlassian account, a Confluence Cloud developer site (go.atlassian.com/cloud-dev) and `forge login` with a scoped API token. In `forge/`:

```sh
npm install
npm run forge -- register        # writes the app id into manifest.yml; build.mjs reads it
npm run build
npm run forge -- deploy
npm run forge -- install         # pick Confluence and the developer site
```

Then open Space apps → "Event Storming boards" in a space, or insert the macro "Event Storming board" on a page.

### Agents: the boards over MCP

The app's `rovo:mcp` module serves three tools at `https://mcp.atlassian.com/forge/<app id>`. A site or organization admin turns them on first: [admin.atlassian.com](https://admin.atlassian.com) → Apps → Sites → the site → Connected apps → the app → its tools. Then, for Claude Code:

```sh
claude mcp add --transport http event-storming-boards https://mcp.atlassian.com/forge/<app id>
```

and `/mcp` in a session to sign in. The tools read as that user, so Confluence's permissions apply.

## What the spike found (2026-12-11)

- **Custom content:** a write on a stale version is refused with HTTP 400 "Version must be incremented … Current Version", not with the 409 of the docs; the store treats both as `VersionConflictError`, and the sync merges the newer version in. Custom content is found by Confluence's search (by type and by text) but is not in the page tree, and Atlassian's MCP server has no tool for it: for agents the `.storm` text would have to be attached to the board as well.
- **Layout:** the board's own view sits in Confluence's content column with its padding. Edge to edge with the sidebar, as Atlassian's own whiteboards are drawn, is not open to apps: `confluence:customContent` has no `layout: blank` (`forge lint` refuses it), and an app frame cannot reach the column's padding. `global:fullPage` (Preview) was tried and dropped: edge to edge, but without Confluence's header and sidebar.
- **Macro:** Forge's iframe resizer sets `height: auto` on `<html>` and `<body>`, so the board's root takes the macro's height. Full screen is the last button of the shell's zoom panel (`ShellOptions.fullScreen`); in the modal the same button writes a pending edit and closes it. Two boards on one page each keep their own settings.
- Confluence rate-limits a user's requests (HTTP 429). Polling every few seconds per open board hits it. **Forge Realtime** replaces it: a channel's default scope is one module on one page, and the board's own view, the macros and the MCP tools share no Confluence context, so a board has a global channel (`boardChannel`) on which only the version number travels, the text is read through REST under the user's permissions. Live: a move in an embedded board shows in the board's own view after 2.5 s (0.8 s of it the save delay).
- **Readers:** `GET /wiki/api/v2/custom-content/{id}/operations` lists `read`, `update`, `delete` for the current user; without `update` the canvas is locked, and the shell no longer offers "Insert example" on a locked, empty board.
- **Conflicts:** Atlassian offers no conflict UI or merge library; its own editors avoid conflicts with live co-editing. The board merges with `mergeStormText` and, where two people changed the same sticky, shows the saved version with an Atlassian flag whose action "Restore my edit" writes the user's version as the next one. Realtime keeps that window small.
- **Export:** a macro's `adfExport` function returns ADF for the PDF and Word export and the page history; without one a Custom UI macro exports nothing. The function cannot run the canvas, so the board renders its own picture in the browser 10 s after its saves have settled and keeps it as the attachment `board-preview.png` of its custom content (attachment scopes: a major version); the function returns it as a `data:` URL in an external `media` node, followed by the board as text (title and link, timeline, aggregates). Live: a page's PDF and Word exports show the board's picture and its text. Confluence's export menu also offers Markdown now.
- **Agents (MCP):** Atlassian's MCP server has no tool for custom content. An app's own tools (`rovo:mcp`, Preview, "suitable for early adopters in production") are served at `mcp.atlassian.com/forge/<app id>` once an admin turns them on per site; `asUser()` there needs the user's app consent, a known issue of Atlassian's. From 5 January 2027 the manifest needs `app.rovo` metadata for it; the app has it. Live from Claude Code: the admin switch is "Expose tools to MCP-compatible apps" in the app's details under Connected apps; after the OAuth sign-in both tools answered, and the board came back as `.storm` text that parses without a finding and round-trips unchanged. The sign-in asks for Atlassian's broad MCP scopes (writing Jira issues, Confluence pages, comments, Compass), far more than the app's tools use: a question customers' admins will ask. The save tool, live: a save on the current version went through, and the board open in the browser showed it before its 60 s check (the tool announces the version on the board's realtime channel); a save on an older base was merged with the version written since; a text with a parser finding and a change to the same sticky (`MergeConflictError: both sides changed actor_customer`) saved nothing and returned the reason and the current text.
- **Attachments (first variant, removed):** the spike first kept each board as a `.storm` attachment of its page. Confluence Cloud has removed v1's content and attachment listing (HTTP 410); listing works with v2 (`/wiki/api/v2/pages/{id}/attachments`), uploading only with v1 (`PUT /wiki/rest/api/content/{id}/child/attachment`). A download without `?version=` can return the previous content right after an upload, and the listing lags behind it, while uploads are not conditional: an overwrite could only be found afterwards by the gap in the version numbers. The code of that variant is in this branch's first commit.
- Every scope change is a major version that each site has to accept again (`forge deploy --approve MAJOR_VERSION_RULE`, `forge install --upgrade`). `forge deploy` reports the app as eligible for "Runs on Atlassian". Two apps on one site would show two macros of the same name in the editor's `/` menu: the product is one app.

## Known gaps

- "Restore my edit" puts the user's whole version back, so the other person's changes of that version go with it; a per-sticky choice needs a merge that reports which stickies conflict.
- The macro hint for a missing board asks the user to open the settings; it cannot open them itself.
- An agent's save only refuses what the parser reports. The DSL keeps lines it does not know, losslessly, so they pass; and a text that leaves out most of the board deletes it, as no check compares the save with the board's size.
- The picture is as old as the last save that settled: an edit in the last 10 s before an export is not in it yet.
- Dark mode: the host follows Confluence's mode through `view.theme.enable()`, but Event Storming has a light theme only (`EVENT_STORMING_THEMES`), so in a dark Confluence the board stays light, as it does in a dark VS Code (checked in the harness with `?theme=dark`).
