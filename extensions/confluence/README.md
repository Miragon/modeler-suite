# Miragon Modelers, the Confluence app

The one Atlassian Forge app that brings the Miragon modelers into Confluence Cloud, on [`@miragon/modeler-confluence`](../../packages/confluence/README.md). It carries six notations, each from its modeler's `apps/confluence`: Event Storming, Wardley Maps, Team Topologies, Context Maps, Value Chain and the Business Model Canvas. Every notation in [`notation-apps.mjs`](notation-apps.mjs) gets the same modules. C4 is not in it yet: it has no IDE editor to mount. The board is not part of it. **A prototype** (#724): deployed to a developer site only.

Its own npm project, outside the suite's workspaces: `@forge/bridge` brings Atlaskit and React 18, which would replace the modelers' React 19 at the root of the suite's lockfile. `package.json` pins Node 24.22.3 through Volta, which Forge CLI 16 needs. Its `overrides` lift runtime dependencies past security advisories that the packages requiring them pin below the fix: `prosemirror-view` (exact in `@atlaskit/editor-prosemirror`, under `@forge/bridge`), and `css-what`, `glob` and `minimatch` (under `@forge/api` → `@forge/manifest`). Drop an entry once its parent accepts the fix (`npm explain <package>`). Advisories inside `@forge/cli`, a dev dependency, stay as they are: it ships an `npm-shrinkwrap.json`, which no override reaches, and CI's dependency review gates runtime dependencies only.

## What it has

Per notation, keyed by its module key:

| Notation              | Module key              | Text     | Resource                |
| --------------------- | ----------------------- | -------- | ----------------------- |
| Event Storming        | `event-storming-board`  | `.storm` | `event-storming`        |
| Wardley Maps          | `wardley-map`           | `.wmap`  | `wardley-maps`          |
| Team Topologies       | `team-topology`         | `.tt`    | `team-topologies`       |
| Context Maps          | `context-map`           | `.cm`    | `context-maps`          |
| Value Chain           | `value-chain`           | `.vc`    | `value-chain`           |
| Business Model Canvas | `business-model-canvas` | `.bmc`   | `business-model-canvas` |

| Module                     | Where                                      | What                                                                                                                                                                         |
| -------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `confluence:customContent` | `/wiki/display/<space>/customcontent/<id>` | the model's own view; its key is part of the content's type, so it is never renamed; no icon yet, as Forge takes only an absolute URL there                                  |
| `macro` with `adfExport`   | any page, `/` menu                         | the notation's icon; its settings open on insert to pick (with pictures) or create a model; it embeds it with full screen; PDF and Word exports show its picture and outline |

Once for all notations: the space page **Miragon models** (`confluence:spacePage`, in the space sidebar under Space apps), every notation's models in the space as Confluence lists its own content (search, a tab per notation, a "Create" menu, a table, newest first); and `rovo:mcp` with the tools **List models**, **Get a model** and **Save a model** (Preview), served at `https://mcp.atlassian.com/forge/<app id>`. The tools find a model's notation from its content type.

| File                      | What                                                                                                                                                                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `notation-apps.mjs`       | the notations, as their `apps/confluence` workspaces: the one list                                                                                                                                                                                                           |
| `build.mjs`               | checks the manifest against the list; per notation its editor and macro settings into `static/<modeler>/`, the space page into `static/models/`, the functions into `src/generated/backend.js`                                                                               |
| `check-functions.mjs`     | loads the built functions in Node and fails when a handler `manifest.yml` names is no function of them (`npm run check:functions`, in CI)                                                                                                                                    |
| `src/`                    | the frames (`ForgeEditor` with `EditorPlace`, `SpacePage`, `MacroPicker`) and the Forge adapters (`ForgeBrowser`, `ForgeFlags`, `ForgeRealtimeChannel`)                                                                                                                      |
| `backend/`                | the functions Forge calls (`index.ts`, one line each), `ForgeServer` and `MacroExportPayload`                                                                                                                                                                                |
| `pages/`                  | the space page and the macro settings                                                                                                                                                                                                                                        |
| `.dependency-cruiser.cjs` | the two sides: `backend/` on the package's `./server` and the notations' `./notation`, `src/` on its browser entry and the notations' `./editor`; `@forge/api` only in the functions, `@forge/bridge` only in the frames. `npm run build` runs it after writing `generated/` |

## Deploy to a developer site

Needs an Atlassian account, a Confluence Cloud developer site (go.atlassian.com/cloud-dev) and `forge login` with a scoped API token:

```sh
npm install
npm run forge -- register        # once: writes the app id into manifest.yml
npm run build
npm run forge -- deploy          # a scope change is a major version: --approve MAJOR_VERSION_RULE
npm run forge -- install         # pick Confluence and the site; later --upgrade
```

**Agents:** a site admin turns the tools on (admin.atlassian.com → Apps → Sites → the site → Connected apps → the app → "Expose tools to MCP-compatible apps"). Then, in Claude Code, `claude mcp add --transport http miragon-models https://mcp.atlassian.com/forge/<app id>` and `/mcp` to sign in. The tools act as that user.

## What Forge does (found December 2026)

- Layout: custom content sits in Confluence's content column with its padding; `layout: blank` is refused for it, and `global:fullPage` (Preview) is edge to edge but has no Confluence navigation.
- Macro frame: Forge's resizer sets `height: auto` on `<html>` and `<body>`, so the editor's root takes the macro's height.
- Resources: a key has at most 23 characters; one resource per notation with the entries `editor` and `picker` (`<resource>/<entry>`), each an HTML file directly in its folder, and one, `models`, for the space page.
- Realtime: a channel's default scope is one module on one page; a model's views and the MCP tools share no Confluence context, so each model has a global channel, on which only version numbers travel.
- MCP: `rovo:mcp` needs `app.rovo` metadata from January 2027. The sign-in asks for Atlassian's broad MCP scopes (writing Jira issues, pages, Compass), more than the tools use. `asUser()` needs the user's consent to the app.
- Versions: every scope change is a major version each site accepts again. `forge deploy` reports the app as eligible for "Runs on Atlassian".
