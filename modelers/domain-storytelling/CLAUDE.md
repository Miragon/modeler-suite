# CLAUDE.md

Domain Storytelling for the Miragon modeler suite: the renderer is
[egon-core](https://github.com/Miragon/egon-core) (GPL-3.0-or-later, Miragon's standalone core of
egon.io, on diagram-js), consumed through `egon-core/collaborative` and `egon-core/style.css` in the
renderer and through `egon-core/document` (no diagram-js, no DOM) in the schema model (its
`egon-core/icons` starter set is pinned by `canonical-texts.sync.browser.test.ts`). The suite wraps
it in `packages/renderer` and puts the shell around it. The
file is `.egn` (EGN 4.0.0 JSON; egon-core also reads egon.io's legacy DST JSON), `meta.notation`
is `domain-story`.

This modeler is `modelers/domain-storytelling` in the suite. The suite's
[`CLAUDE.md`](../../CLAUDE.md) holds the rules for every modeler; this file adds what is special
here. Run its scripts from the repository root as `npm run domain-storytelling <script>`.

**Status: in progress and held back** (`HELD_BACK` in `.github/scripts/release-plan.mjs`): a
release tags its components and publishes nothing of it.

## Licence

This folder is **GPL-3.0-or-later** (its own [LICENSE](LICENSE), `"license"` in every
`package.json`), the rest of the suite MIT. The board does not carry it (`NOT_ON_THE_BOARD` in
`modelers/board/apps/editors/build/aliases.mjs`, and the board's dependency-cruiser rule
`no-gpl-modeler`). The web app states the licence in its JSON-LD through `license` in
`modelerSuite.listing`, and its build writes `LICENSE.txt` and `THIRD_PARTY_NOTICES.txt` beside
the page. The notices are `apps/webapp/THIRD_PARTY_NOTICES.md`, which `npm run notices -w
apps/webapp` writes from the page's module graph as the extension's script does for the VSIX: every
package the page bundles (egon-core's runtime dependencies among them), egon-core's own notices
(its `dist/THIRD_PARTY_NOTICES.txt`, complete since 0.7.0,
[egon-core#458](https://github.com/Miragon/egon-core/issues/458)) and the Lucide icons the shell
and the renderer's stylesheet copy; `notices.sync.test.ts` keeps it fresh and
`check:build` checks the licence and the notices in the build. Without a `netlify.toml` the web app is deployed nowhere: the release
and the pull request previews deploy only the web app of a modeler that has one.

## Packages

Every workspace is `private`: a package that depends on a GitHub archive must not be published.
The packages export their TypeScript source (`"exports": { ".": "./src/index.ts" }`), have no
`dist`, and `build` is a type check; the apps bundle them from source (aliases in
`apps/webapp/vite.config.ts`, `apps/ide-editor/esbuild.mjs` and the `paths` of each tsconfig).

| Workspace               | Name                                        | DOM |
| ----------------------- | ------------------------------------------- | --- |
| `packages/schema-model` | `@miragon/domain-storytelling-schema-model` | no  |
| `packages/renderer`     | `@miragon/domain-storytelling-renderer`     | yes |
| `apps/ide-editor`       | `domain-storytelling-ide-editor`            | yes |
| `apps/vscode`           | `domain-storytelling-modeler` (extension)   | yes |
| `apps/webapp`           | `@miragon/domain-storytelling-webapp`       | yes |
| `e2e`                   | `@miragon/domain-storytelling-e2e`          | yes |

**DOM boundary (P1):** `schema-model` (`modelerSuite.domFreePackages`) never imports diagram-js,
DOM libraries or egon-core but for its entry `egon-core/document`, and never uses `window` /
`document`. `egon-core/document` loads in plain Node: it imports nothing but its own chunks and
`@miragon/modeler-api`. Oxlint and dependency-cruiser enforce it. For egon-core both have a rule of
this modeler: `domFreeRestrictedImports` in `oxlint.config.ts` (every entry but `egon-core/document`;
the preset adds it to its own `no-restricted-imports` lists of the DOM-free packages, since a list
of the modeler's own would replace them) and `dom-free-no-egon-core` in `.dependency-cruiser.cjs`
(every file of egon-core but `dist/document.js` and its `.d.ts`). `test/modeler-boundaries.test.ts`
at the root pins both, both ways.

## The `.egn` file (`packages/schema-model`)

egon-core writes, reads and checks the text, also without a canvas (`egon-core/document`); the
schema model puts what a host needs around it:

- `EGN_SUFFIX`, `EGN_VERSION` (`4.0.0`), `STARTER_ICON_SET` (Person and Document, read from
  egon-core's `newStoryDocumentText()`).
- `newModelText(title)` (`NewDomainStory`: the title folded to one line, then egon-core's
  `newStoryDocumentText`), `EMPTY_DOCUMENT` (`newModelText("")`, also what a blank file imports as)
  and `EXAMPLE_DOCUMENT` (`CinemaTicketExample.text`, "Buying a cinema ticket",
  `example/buying-a-cinema-ticket.egn`): the canonical bytes egon-core's `exportText()` writes for
  them, so a new file is not dirty once the editor has loaded it.
  `canonical-texts.sync.browser.test.ts` in the renderer pins that.
  `new CinemaTicketExample(text).withExampleInserted()` is "Insert example".
- `./notation` (`domainStorytellingNotation`): the contract's `NotationDescriptor`, what a host
  without the canvas knows of the notation (id `domain-story`, the names, `.egn`, the themes
  `["light"]`, the example, `newModelText`, `withExampleInserted`, the findings), with egon-core's
  `mergeDomainStoryText` as `merge` and an outline of the suite's own (`StoryReading` in
  `src/notation/story-reading.ts`: the story's title, description and scope, its actors, work
  objects, activities as sentences in sequence order, groups and annotations; empty for a text the
  import refuses). `StoryContent` reads the elements of every shape egon.io wrote, a document
  written as JSON text included, and `SequenceNumbers` numbers the activities as egon-core's
  import repairs them (`repairSequenceNumbers`), so the outline tells what the canvas shows.
  `notation.conformance.test.ts` binds the contract's notation kit with no skip. The hosts read
  their themes, example and findings here, never from the renderer.
- `documentProblems(text)` for VS Code's Problems view, the web app's open check and the IDE
  editor's Insert example: egon-core's `checkStoryDocumentText`, the one reason its import refuses
  the text (it stops at the first), as an error with egon-core's message at the place its `path`
  names (`DocumentPlaces`: the value, the object that lacks a field, the string that holds a level
  written as JSON text, the first line for the whole text), under a code from the suite's
  vocabulary (`RefusalCode`; `DOCUMENT_PROBLEM_CODES`, each described in
  [the schema model's README](packages/schema-model/README.md#finding-codes)). egon-core takes any
  version; one past EGN 4.0.0 is the suite's own warning `version-unknown`. A blank text has no
  finding. `problems.sync.browser.test.ts` in the renderer imports `REFUSED_TEXTS` (one text per
  refusal reason) and `TAKEN_EDGE_TEXTS` through the real import and fails on any text the two
  judge differently.

## Renderer architecture (`packages/renderer`)

The suite writes no notation code: `src/collaborative/client.ts` wraps egon-core's
`createCollaborativeModeler` and `createCollaborativeViewer` for the contract and the shell.

- `createCollaborativeModeler(options?)` takes the contract's options plus `additionalModules`
  (instantiated in every editor session egon-core builds, after the wrapper's own). It attaches
  egon-core at once to its own container (`div.domain-storytelling`, `CONTAINER_CLASS`), so
  `diagram.get` works before a host places it; a host calls `attachTo(host)` once or moves
  `diagram.container` itself.
- `diagram.get(name)` reaches the **live** session's injector, read anew per call
  (`live-session.ts`: the newest session whose `editorSessionPurpose.current` is `"live"`):
  egon-core builds other sessions for an import's rehearsal and for visual exports. Its services
  come as they are: egon-core fires `import.render.start` and `import.done` on the live session,
  which `connectDiagramJs` syncs the empty hint and the viewport on, and counts a view change
  through the session's `canvas` or `zoomScroll` as the host's, so the shell's zoom and fit keep an
  open label editor open while the user's own wheel and pan commit it.
- `importText` maps a blank text to `EMPTY_DOCUMENT`: egon-core refuses a blank text, since a file
  is blank for a moment while a program rewrites it. What the user copied outlives an import (a VS
  Code undo, redo, revert or a peer's edit), and a paste that needs an icon the shown story has no
  artwork for draws nothing (egon-core#469, ADR ICO-7).
- egon-core's version banner (`domainStoryVersionBanner`) is replaced by a no-op: the chrome is the
  shell's.
- Read-only lock: egon-core's `setReadOnly(boolean)` and `isReadOnly()`, passed through; the IDE
  editor's `setCanvasReadOnly` calls it (the shell shows the marks and their delay). It holds
  across every import; selection, lasso, hand, copy, zoom and pan stay. egon-core's palette acts on
  a locked story only for its own entries, so `StoryPaletteTools` lets a click on the Hand entry
  through itself until egon-core offers that entry
  ([egon-core#498](https://github.com/Miragon/egon-core/issues/498)).
- The palette: egon-core places an element whose entry is clicked without a pointer (Enter or
  Space) at the free area's centre, selects it and opens its label editor, as one undo step; a
  second one lands 20 units down and right, where guide §5.5 says 24
  ([egon-core#497](https://github.com/Miragon/egon-core/issues/497)). `StoryPaletteTools.ts` adds
  the Hand entry (egon-core binds H but offers no entry; its glyph is Lucide's `hand`, drawn as
  egon-core draws its tool glyphs, `icon-domain-story-hand-tool` in the stylesheet) and the titles
  and keys of lasso, hand and space.
- `createCollaborativeViewer` is egon-core's viewer: `meta.editable === false`, read-only for good,
  no palette or context pad. `appearance` (the kit's `appearanceSurface`, which egon-core does not
  offer) gives the notation's themes (`["light"]`), so the contract kit's appearance and viewer
  cases run.
- `diagramMenu` and `diagramShortcuts` (`src/diagram-menu/`) are structural mirrors of the shell's
  types; the renderer never imports the shell.
- The CSS entry is `@miragon/domain-storytelling-renderer/style.css`
  (`src/style/domain-storytelling.css`): the vendored tokens, egon-core's `style.css`, the hand
  tool's glyph, and the mapping of diagram-js's colours onto the `--cd-ui-*` roles. The apps alias
  that subpath before the package itself (esbuild would otherwise append it to the index alias).

The wrapper's workarounds each have an issue in egon-core, and go with the release that brings it,
keeping the test that shows it: the Hand entry under the lock (egon-core#498). Since egon-core
0.7.0 the import events (egon-core#462), host view changes that keep an open interaction open
(#463), the activity popup under the lock (#464), the read-only lock and the viewer (#460),
keyboard creation (#467), the live editor session (#468), and for the schema model the merge
(#461), the new story's text (#465) and the import's checks as data (#466) are egon-core's. The
no-op version banner stays: the chrome is the shell's. No module of the wrapper stops an event
egon-core relies on: egon-core ignores such a stop and reports it through `reportError` (its ADR
ARC-10), which the browser tests' `mounts` record and most suites fail on. egon-core names an
icon's class `egon-icon-<name>` and a built-in glyph's `icon-domain-story-<glyph>`; the stylesheet
colours both, and `palette-icons.sync.browser.test.ts` pins the names.

## Architecture

The modeler follows the suite's [architecture rules](../../docs/architecture/rules.md). What it
looks like:

- Every function has an owner (C11): the schema model's check is a `StoryDocumentCheck` with
  `RefusalCode`, `DocumentPlaces` and `FindingText`, its outline a `StoryReading` with
  `StoryOutline`, `SequenceNumbers` and `StorySentences` over `StoryContent`; the renderer's mount is a `StoryMount` (`client.ts`), its sessions
  `LiveSessions`.
- The renderer builds on `@miragon/modeler-diagram-js` (the appearance surface, the shortcut
  chips). Its folders stand in layers, named in [`.dependency-cruiser.cjs`](.dependency-cruiser.cjs):
  theme ← palette and the diagram menu ← collaborative.
- The web app is the shell's `startWebModeler` around a `StoryCanvas`
  (`apps/webapp/src/story-canvas.ts`), with a `BrowserDocumentStore` and a `StoryLinkCodec`; the
  extension's diagnostics are the shell's `NotationDiagnostics` (`StoryDiagnostics`), its commands
  `new DiagramCommands(editors).register()`, its editor `new DiagramEditor(context).register()`.
- The e2e suite runs on the shell's test pages and page objects (`WebAppPage`,
  `VsCodeWebviewPage`, `VsCodeWebviewTestPage`, `ShippedWebview`, `LabelEditor`,
  `ShortcutsDialog`) and `tooling/playwright.mjs`.
- Every test is named after its file (T1); drift tests end in `.sync.test.ts` or
  `.sync.browser.test.ts`, the merge kit's in `.conformance.browser.test.ts`.

## Dependencies

egon-core is pinned by the URL of its release archive (0.7.0) in `packages/renderer` and
`packages/schema-model`, the two workspaces that import it; see [the rule](.claude/rules/package-json-fixed-versions.md). It brings
`diagram-js` 15.30.1, `didi` 12.0.0 and `@miragon/modeler-api` 2.1.0 as plain dependencies, which
npm dedupes with the suite's while they match. A diagram-js or didi bump needs an egon-core
release that follows it; a contract bump does not, as egon-core's copy of the contract may sit
beside the suite's until it follows (see [the rule](.claude/rules/package-json-fixed-versions.md)). The
suite's `min-release-age` does not reach the URL; egon-core holds itself to the same 7-day age
gate, allowed install scripts and Dependabot cooldown instead (its ADR ENG-1, [egon-core#471](https://github.com/Miragon/egon-core/pull/471)).

## Design system

`packages/renderer/src/theme/` vendors `cd-tokens.generated.css` and `.json` byte for byte (entries
in `.miragon/brand-assets.yaml` and `.sha256`), no `cd-canvas.css`: the board's tests count those.
The renderer's own stylesheet does not live under `src/assets/` for the same reason.

## Tests

- `npm run domain-storytelling test`: the schema model (`newModelText`, the example,
  `documentProblems`, the outline, and the contract's notation kit in
  `notation.conformance.test.ts`), the renderer's menu and the token drift `theme.sync.test.ts` (no colour
  literal, roles only, the vendored tokens' checksums), and the apps' unit tests; in
  `apps/vscode/test/` the drift tests `tokens.sync.test.ts` (the vendored tokens against the shell's sizes) and
  `menu.sync.test.ts` (the renderer's menu against the shell's types), and `notices.sync.test.ts`
  (`THIRD_PARTY_NOTICES.md` is not stale), as `apps/webapp/test/notices.sync.test.ts` for the
  web app's.
- `npm run domain-storytelling test:browser`: Chromium. `conformance.browser.test.ts` runs the
  contract's kit with no skip and no pinned exception (`onSkip` and `onAdvisory` throw), the
  appearance and viewer cases included. The other suites cover the canonical texts, merge,
  `documentProblems` against the real import, and in `client.browser.test.ts` keyboard creation,
  the read-only lock, the live `diagram`, the host view and import events, the import after a copy
  (egon-core#394) and the clipboard across an import (egon-core#469), and that egon-core reports
  nothing through `reportError` from import to destroy; the group membership of egon-core#395
  and the merge of egon-core#396, the palette's tools (`StoryPaletteTools.browser.test.ts`) and its
  icon classes.
- `npm run domain-storytelling test:e2e`: Playwright in `e2e/`, projects `webapp` (port
  `E2E_PORT`, default 5185) and `vscode-webview` (`E2E_WEBVIEW_PORT`, default 5195): the shell's
  kit on both hosts (`csp` on the shipped production bundle), the document both ways in VS Code
  and a copy that survives VS Code's undo (`document-sync.spec.ts`) and the webview's exports (`vscode/webview.spec.ts`), and in the web
  app opening a file (a blank one, egon.io's older DST format as `.dst` and `.egn`, a refused one:
  `open-file.spec.ts`), the exports and the EGN round trip (`export-roundtrip.spec.ts`), Share
  (`webapp-share.spec.ts`) and the focus a chrome control hands back
  (`webapp-focus-hand-back.spec.ts`). `webapp-webkit` runs the last two in WebKit.
- `npm run test:vscode:docker -w @miragon/domain-storytelling-modeler-workspace`: the packed
  extension in a real VS Code in a Linux container, with the smoke test's default edit. Never
  `test:vscode` on macOS.

## Ports

Web app dev server 5185, e2e webview test page 5195.

## Not here yet

`apps/orca` and `apps/confluence` (C4 has neither): follow-ups once the modeler is public. No
`docs/` folder (demo, screenshots), `netlify.toml`, docs-site page, Claude plugin or
extension-pack entry while it is held back. The extension's icons and the web app's favicon are
placeholders until the brand has an icon for this notation.
