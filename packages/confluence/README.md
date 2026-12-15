# @miragon/modeler-confluence

Every Miragon modeler in Confluence Cloud, without knowing any notation: the editor host, where a model is stored, how open copies stay in step, what agents can do over MCP and what a page export shows. A notation brings itself as a `ConfluenceNotation`; the one Forge app, `extensions/confluence`, puts the notations together.

**Private, a prototype** (#724): no release, no npm package yet. Consumed from source by the modelers' `apps/confluence` and by `extensions/confluence`.

## How a model lives in Confluence

- A model is **custom content of its own** in a space, its text in the `raw` body (Event Storming: `.storm`). The space page "Miragon models" lists and creates the models of every notation; a macro embeds one by its id in any page and opens it full screen.
- Every write goes through **Confluence's version check**: a write on a stale version is refused, and the newer version is merged into the user's edit with the notation's merge.
- The open copies of a model (its own view, the macros, the MCP tools) announce each saved version on the model's **Forge Realtime** channel; only the version number travels, the text is read under each reader's permissions. Polling every 60 s backs it up.
- A reader without `update` among the model's operations gets a **locked canvas**.
- The model renders its **picture** after its saves have settled and keeps it as an attachment; a page's PDF and Word export shows it with the notation's outline.
- Agents list, read and save models through the app's MCP tools; a save on an older version is merged, a text with parser findings or a change to the same elements saves nothing and says why.

## Structure

| Folder                                       | What                                                                                                                                    | Depends on                                 |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| [`src/core`](src/core/README.md)             | Value objects, ports, the use cases `ModelSync`, `AgentModelSave`, `PictureRefresh`, `PictureLoader`, and the `ConfluenceNotation` port | `@miragon/modeler-api` (types)             |
| [`src/confluence`](src/confluence/README.md) | Confluence's REST API: `ConfluenceClient`, `CustomContentModels`, `PictureAttachment`, `ConfluenceSpaces`                               | core                                       |
| [`src/browser`](src/browser/README.md)       | A modeler's editor in a Confluence frame: `ConfluenceEditorHost`, `ModelFrame`, `ModelChooser`, the editor page                         | core, confluence, `@miragon/modeler-shell` |
| [`src/server`](src/server/README.md)         | What Forge functions run, without DOM: `ModelTools` (MCP), `PageExport` and `AdfDocument` (ADF)                                         | core, confluence                           |
| [`src/testing`](src/testing/README.md)       | The local harness: a fake Confluence page and API, and the ports for an editor frame in it                                              | core, confluence, browser                  |
| `src/build`                                  | `bundleModelEditor`: one notation's editor bundle with the editor page                                                                  | esbuild                                    |

Dependencies point inward: `browser`, `server` and `testing` → `confluence` → `core`, and another folder is used through its `index.ts` only. Nothing here imports `@forge/*` or a notation: the Forge app hands in its access to Confluence (`ConfluenceFetch`), its realtime (`ModelChannel`), its flags (`ConfluenceFlags`) and what an editor may ask of the frame (`EditorPlatform`: opening a link outside Confluence, opening another model of the space by its title, its flags). `.dependency-cruiser.cjs` holds these rules (`npm run depcruise`, part of `lint`), and `test/confluence-boundaries.test.ts` at the root checks that each rule still rejects an import it forbids.

| Export                                                                    | For                                                                                  |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `.`                                                                       | the browser: the editor in a frame, the model chooser (core and confluence included) |
| `./server`                                                                | Forge functions: MCP tools, page export (core and confluence included)               |
| `./testing`, `./testing/harness-server`, bin `modeler-confluence-harness` | a notation's local harness                                                           |
| `./build`                                                                 | the editor bundler for the Forge app and the harness                                 |

## A notation in Confluence

A modeler adds `apps/confluence` (see `modelers/event-storming/apps/confluence`; Wardley Maps, Team Topologies, Context Maps, Value Chain and the Business Model Canvas have one too):

- `src/notation.ts`, without DOM: `confluenceNotation: ConfluenceNotation`: its module key (the custom content type, never renamed), name and collection name (the space page's tab), file suffix, example, merge, parser findings and outline. The Forge functions bundle it for Node, so it and its reading class import no shell, no stylesheet and no editor (rule `confluence-notation-dom-free` of the suite's dependency-cruiser preset).
- `src/editor.ts`: `createConfluenceEditor(platform): ConfluenceEditor`, the notation with its IDE editor (the one VS Code and Orca mount) and the editor's stylesheets; one per frame, as an editor may keep what it mounts.
- `esbuild.mjs`: `confluenceEditorBundle`, the editor's esbuild options; `confluenceIcon`, the path of the notation's icon (the macro, its settings, the space page); and where the functions need options of their own, `confluenceFunctionsBundle`.

Then one line in `extensions/confluence/notation-apps.mjs` and its modules in the manifest, which the app's build checks.

## Tests

- `npm test -w @miragon/modeler-confluence`: the use cases against an in-memory repository and the value objects.
- `npm run test:e2e -w @miragon/modeler-confluence`: one Playwright spec (`e2e/harness.spec.ts`) against every notation of `extensions/confluence/notation-apps.mjs`, a project and a harness server each (ports from 5310, `CONFLUENCE_E2E_PORT`): an edit saved as the next version, another open copy following it, the lock for a reader, full screen, the picture for page exports. Needs `npx playwright install chromium` once.
- A notation's harness by hand: `npm run build` and `npm run harness` in its `apps/confluence` (http://localhost:5198, `?model=…&theme=dark`; an id starting with `readonly-` is read-only).

## What Confluence and Forge do (found on Confluence Cloud, December 2026)

| Topic          | Finding                                                                                                                                                                                                                                                                       |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Custom content | A stale write is refused with HTTP 400 "Version must be incremented … Current Version", not the 409 of the docs; `?version=n` reads an older version with its body. It is in Confluence's search but not in the page tree, and Atlassian's own MCP server has no tool for it. |
| Operations     | `GET /wiki/api/v2/custom-content/{id}/operations` lists `read`, `update`, `delete` for the current user.                                                                                                                                                                      |
| Attachments    | v2 lists them, only v1 uploads (`PUT …/child/attachment`); uploads are not conditional, and a download without `?version=` can be stale right after an upload. That is why a model's text is custom content, not an attachment.                                               |
| Rate limit     | Polling every few seconds per open model hits HTTP 429; Forge Realtime replaces it.                                                                                                                                                                                           |
| Conflicts      | Atlassian offers no conflict UI or merge library; its editors avoid conflicts with live co-editing. A merge conflict shows an Atlassian flag with "Restore my edit".                                                                                                          |
| Export         | A Custom UI macro exports nothing without `adfExport`; PDF and Word take a picture as a `data:` URL in an external media node.                                                                                                                                                |

## Known gaps

- "Restore my edit" restores the user's whole version, also over unrelated changes of the other person (a merge that names its conflicts is a question for every modeler).
- An agent's save refuses only parser findings: lines a notation keeps losslessly pass, and a text that leaves out most of a model deletes it.
- The picture follows a frame's saves once they have settled (10 s). A version saved elsewhere (an agent, a new model from the space page) gets its picture when someone who may edit the model next opens it: the attachment's comment names the version the picture shows.
- The macro hint for a missing model cannot open the macro's settings itself.
