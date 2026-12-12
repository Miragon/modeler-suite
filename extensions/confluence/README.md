# Miragon Modeler for Confluence

The one Atlassian Forge app that brings the Miragon modelers into Confluence Cloud, on [`@miragon/modeler-confluence`](../../packages/confluence/README.md). Today it carries Event Storming; every notation in [`notation-apps.mjs`](notation-apps.mjs) gets the same modules. **A prototype** (#724): deployed to a developer site only.

Its own npm project, outside the suite's workspaces: `@forge/bridge` brings Atlaskit and React 18, which would replace the modelers' React 19 at the root of the suite's lockfile. `package.json` pins Node 24.22.3 through Volta, which Forge CLI 16 needs.

## What it has

Per notation (Event Storming: `event-storming-board`):

| Module                     | Where                                      | What                                                                                                                  |
| -------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `confluence:customContent` | `/wiki/display/<space>/customcontent/<id>` | the model's own view; its key is part of the content's type, so it is never renamed                                   |
| `confluence:spacePage`     | the space sidebar, under Space apps        | lists the space's models and creates one                                                                              |
| `macro` with `adfExport`   | any page, `/` menu                         | its settings pick or create a model; it embeds it with full screen; PDF and Word exports show its picture and outline |

Once for all notations: `rovo:mcp` with the tools **List models**, **Get a model** and **Save a model** (Preview), served at `https://mcp.atlassian.com/forge/<app id>`.

| File                | What                                                                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `notation-apps.mjs` | the notations, as their `apps/confluence` workspaces: the one list                                                                        |
| `build.mjs`         | per notation its editor, space page and macro settings into `static/<modeler>/`; the functions into `src/generated/backend.js`            |
| `src/`              | the frames (`ForgeEditor` with `EditorPlace`, `ModelsPage`) and the Forge adapters (`ForgeBrowser`, `ForgeFlags`, `ForgeRealtimeChannel`) |
| `backend/`          | the functions Forge calls (`index.ts`, one line each), `ForgeServer` and `MacroExportPayload`                                             |
| `pages/`            | the space page and the macro settings                                                                                                     |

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
- Resources: a key has at most 23 characters; one resource per notation with the entries `editor`, `models` and `picker` (`<resource>/<entry>`), each an HTML file directly in its folder.
- Realtime: a channel's default scope is one module on one page; a model's views and the MCP tools share no Confluence context, so each model has a global channel, on which only version numbers travel.
- MCP: `rovo:mcp` needs `app.rovo` metadata from January 2027. The sign-in asks for Atlassian's broad MCP scopes (writing Jira issues, pages, Compass), more than the tools use. `asUser()` needs the user's consent to the app.
- Versions: every scope change is a major version each site accepts again. `forge deploy` reports the app as eligible for "Runs on Atlassian".
