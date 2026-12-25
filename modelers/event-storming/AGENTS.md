# AGENTS.md

TypeScript library for viewing and editing [Event Storming](https://www.eventstorming.com/) boards,
built on [diagram-js](https://github.com/bpmn-io/diagram-js) (MIT). Shared core for two targets:
a web app and a VS Code extension.

This modeler is `modelers/event-storming` in the Miragon modeler suite. The suite's
[`AGENTS.md`](../../AGENTS.md) holds the rules for every modeler (setup, commands, commits and
signing, exact pins, releases, the design system, the contract and shell boundaries); this file
adds what is special to Event Storming. Run its scripts from the repository root as
`npm run event-storming <script>`, or as `npm run <script>` inside `modelers/event-storming`.

## Packages

The workspaces are `packages/*`, `apps/*` and `e2e` of this folder. Internal
`@miragon/event-storming-*` dependencies pin to the referenced package's **current version** (npm
links them to the local workspace because the local version satisfies the pin); the one exception
to exact pins are the consumer-shared runtime libs declared as ranged `peerDependencies` (see
Conventions).

| Package                                | Purpose                                                                                                                      | DOM |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --- |
| `@miragon/event-storming-schema-model` | Board metamodel and `Board` (timeline, moves, retyping, colours), Zod validation, JSON serialization, vocabulary, aggregates | no  |
| `@miragon/event-storming-dsl`          | `.storm` text DSL ↔ model (lossless round-trip); `./notation`: the notation's descriptor                                     | no  |
| `@miragon/event-storming-renderer`     | diagram-js bootstrap, renderer, viewer, import/export, CSS                                                                   | yes |
| `apps/webapp`                          | Vite demo editor                                                                                                             | yes |
| `apps/ide-editor`                      | The board's IDE editor (`IdeEditorDefinition`), mounted by `apps/vscode` and `apps/orca`                                     | yes |
| `apps/vscode`                          | VS Code extension: custom editor for `.storm`                                                                                | yes |
| `apps/orca`                            | Orca plugin: the same editor as an Orca custom editor, built into `apps/orca/plugin/`                                        | yes |

**P1, the DOM boundary:** the DOM-free packages (`schema-model`, `dsl`) must **never**
import `diagram-js`/DOM libraries (`tiny-svg`, `min-dom`) or use the DOM (`window`/`document`).
Enforced twice, by Oxlint (`no-restricted-imports`/`no-restricted-globals`) **and** `dependency-cruiser`,
so a violating import fails `npm run event-storming lint` and `npm run event-storming depcruise`.

## Architecture

The modeler meets every rule of the suite's [architecture rules](../../docs/architecture/rules.md)
with no exception: keep it that way. What it looks like:

- The schema model's data is read-only; `Board` (`Board.of(board)`) reads it in timeline order,
  checks that the canvas can draw it and makes a changed board with its `with…` methods.
- The DSL's `./notation` entry is the `NotationDescriptor` (`eventStormingNotation`): names, the
  suffix, the themes, the example, `newModelText`, the merge, the findings and the outline. Hosts
  take what they know of the notation from there, never from the renderer.
- The renderer's folders stand in layers, named in [`.dependency-cruiser.cjs`](.dependency-cruiser.cjs):
  theme and model ← view-options ← draw ← elements ← the services (modeling, io, rules, …) ←
  gesture and keyboard ← the editors of one element ← their tools ← context pad and palette ←
  aggregates and board menu ← viewer ← collaborative. A folder is used through its `index.ts`; a
  new folder needs its place in a layer. Only `EventStormingModeling` writes an element's
  properties, with one method per intent.
- The web app is the shell's `startWebModeler` around a `WebCanvas` (`board-canvas.ts`); the e2e
  suite runs on the shell's page objects and `tooling/playwright.mjs`.
- Every function has an owner (C11), and no class is a bag of static methods: only the entries (`parseDSL`, `serializeDSL`, `createCollaborativeModeler`, the schema model's functions, `activate`, …) stand free. A helper of a diagram-js service is a `private` or `static` method of it; what several classes of a folder share is a class whose instance holds what its methods have in common: `TimelineOrder` and `CodeUnitOrder` (the items they sort), `PlaceholderName`, `SuggestionRank`, `DrawableRange` (the elements it checks), `BoardValidation` (the data it validates), `BoardSerializer` (the board it writes) and `LabelWords` (a label's words) in the schema model; `StormParser` (one read of a text, `parseDSLWithDiagnostics`), `StormComments`, `Lexer` (one line), `LineWriter` (one board), `BoardTitle`, `StormTextMerge` (the three boards it merges) and `StormExample` (the document it inserts into) in the DSL; `DrawnShape` (a shape), `NoteBox` (a note's label), `StickyFill` (a fill and its text colour), `ChromeIcon`, `NoteRuns` (a line's runs), `TextWrap` (the width it wraps to) and `PaletteIcon` (a fill and stroke) in `draw`; `DRAWING_SHAPES.is` and `NOTE_SHAPES.is` in `model`; `NoteEdit` (a note's WYSIWYG edit) and `NoteEditorDom` (the editor's root) in `label-editing`; `AggregateTable` (the document and the keys it gave) in `aggregates`; `MenuEntries` (the host's actions) in `board-menu`; `BoardStickies` (the registry) in `vocabulary`; `CollaborativeEventStorming`, one instance per mount, in `collaborative`; `IdeBoardEditor`, `TypeCaptionsState` and `BoardPicture` in `apps/ide-editor`; `BoardCommands` (the open board editors) in `apps/vscode`. A viewer counts its own running imports (`isReplacingBoard()`).
- The sources stay within complexity 25, 100 lines per function, 500 lines per file and four parameters, with no ceiling; the constructors didi injects by position keep their parameters behind `// oxlint-disable-next-line max-params`. More parameters become one object with `readonly` fields (`LabelSuggestionListOptions`, `NoteEditOptions`).
- Every test has its file (T1): `foo.test.ts` and `foo.browser.test.ts` test `foo.ts` of their workspace, so the renderer's tests carry the names of its services (`EventStormingKeyboard.test.ts`, `CollaborativeEventStorming.browser.test.ts`). The canvas chrome's motion and its keys on a hidden host run through the entry, in `index.browser.test.ts`; the kit bindings (`notation.conformance.test.ts`, `conformance.browser.test.ts`) and the drift tests (`*.sync.test.ts`, the extension's `notices.sync.test.ts`) are named for what they check.

## Commands

- `npm run event-storming build`: all packages; the unit tests resolve the workspace packages from
  `dist`, so build before `npm run event-storming test` · `npm run event-storming build:webapp`
  (then `npm run check:build -w modelers/event-storming/apps/webapp` checks the mode markup and the
  shell's licence comment in `dist`, as CI does) · `npm run event-storming build:vscode` · `npm run event-storming build:orca` (the Orca plugin into
  `apps/orca/plugin/`, see the suite's [`CONTRIBUTING.md`](../../CONTRIBUTING.md#orca-plugins))
- `npm run event-storming dev:webapp` (alias: `npm run event-storming dev`) serves the webapp via
  [Portless](https://portless.sh) at a per-worktree `https://<branch>.event-storming.localhost` URL
  (Portless-derived from the git worktree; config in
  [`apps/webapp/portless.json`](apps/webapp/portless.json); one-time setup in the suite's
  [`CONTRIBUTING.md`](../../CONTRIBUTING.md#dev-servers)). `npm run event-storming dev:webapp:plain`
  for plain Vite on `:5180`. Its Vite config reads the notation's themes from the DSL's `dist`, so
  `npm run event-storming build` comes first. · `npm run event-storming dev:vscode`
- `npm run event-storming test`: Vitest · `npm run event-storming typecheck` (also
  `apps/webapp/vite.config.ts`, through `apps/webapp/tsconfig.config.json`) ·
  `npm run event-storming lint` (Oxlint + typecheck)
- `npm run event-storming test:browser`: Vitest in Chromium (renderer integration and the
  `@miragon/modeler-api` conformance kit; the notation and merge kits of `eventStormingNotation`
  run in `test`) ·
  `npm run event-storming test:e2e`: Playwright, four
  projects: `webapp` (the web app, incl. the shell conformance kit on the `web` host),
  `vscode-webview` (the webview inside the shell's VS Code stub, incl. the kit on the `ide` host),
  `orca-editor` (the Orca editor inside the shell's Orca stub, the kit with `ideHost: "orca"` and
  the document sync with an agent's writes) and `webapp-webkit` (the web app's Share and focus hand-back specs in WebKit;
  `npx playwright install chromium webkit` once); one project with
  `npm run test:e2e -w modelers/event-storming/e2e -- --project=vscode-webview` (the alias
  `npm run event-storming` passes no flag on, so neither `--project` nor `--grep`), other ports via
  `E2E_PORT` / `E2E_WEBVIEW_PORT` (default 5180 / 5190)
- `npm run event-storming test:orca:docker`: the Orca plugin in a real Orca in a Linux container
  (the shell's `modeler-shell-orca-docker` and `runOrcaSmoke`: validate, load, render, themes, the
  plugin's logs; screenshots in `test-results/orca-smoke/`);
  `test:orca` runs it on Linux under `xvfb-run -a` with `ORCA_APP` set and refuses the Mac.
- `npm run event-storming test:vscode:docker`: the VS Code smoke test below in a Linux container
  under `xvfb-run -a` (the shell's `modeler-shell-vscode-docker`): the way to run it locally, since
  no VS Code window opens; needs Docker. It copies the suite in without `node_modules`/`.git`, runs
  `npm ci` there and brings `test-results/vscode-smoke/` back; options such as
  `--env VSCODE_VERSION=1.96.0 --env VSCODE_SMOKE_KEEP=1` (VS Code's logs in `vscode-logs/`) go to
  the workspace, since the alias passes no flag on:
  `npm run test:vscode:docker -w @miragon/event-storming-modeler-workspace -- --env …`.
- `npm run event-storming test:vscode`: the packaged extension in a real VS Code on the host, for
  CI and for watching the window (Vitest project `vscode`,
  [`apps/vscode/test-smoke/`](apps/vscode/test-smoke/)): packs it as the release does
  (`vsce package`, which runs `vscode:prepublish`), unpacks the VSIX outside the repo and runs the
  shell's `runVsCodeSmoke` (open `smoke.storm`, palette edit, save, undo, the four default themes,
  screenshots in the gitignored `test-results/vscode-smoke/`); no build needed, on macOS a VS Code
  window opens for about half a minute and takes the focus, the first run downloads VS Code into
  the OS cache; `VSCODE_VERSION=1.96.0` for another version, `VSCODE_SMOKE_KEEP=1` keeps VS Code's
  profile and logs, `VSCODE_SMOKE_VSIX=<file>` smokes a packaged VSIX instead of packing one. The
  test is not retried: the driver (shell 0.4.1) reads a save only once the tab is clean and repeats
  a theme switch VS Code missed, so every failure fails the run. When CI runs it is in the suite's
  [docs/ci-and-releases.md](../../docs/ci-and-releases.md); details in
  [`CONTRIBUTING.md`](CONTRIBUTING.md).
- `npm run event-storming format`: Prettier · `npm run event-storming depcruise`: check the
  module graph

## Releases

Each package here (`schema-model`, `dsl`, `renderer`, `vscode`, `webapp`) is
released with its own version and changelog through the suite's one release PR; the mechanics,
including how internal `@miragon/event-storming-*` pins (peer dependencies included) follow a
release, are in [docs/ci-and-releases.md](../../docs/ci-and-releases.md). A release publishes the
`packages/*` libraries to npm (with provenance) and the VS Code extension
(`miragon-gmbh.event-storming-modeler`) to the VS Code Marketplace and Open VSX.

## Conventions

- Keep core packages (`schema-model`, `dsl`) strictly DOM-free (P1, above).
- The `.storm` DSL round-trip must stay lossless (unknown lines survive via `rawPassthrough`);
  board JSON serialization must be deterministic. `Board`'s `with…` methods return a new board and never change the one
  they are called on.
- Every diagnostic of the parser carries a `code` of `PARSE_DIAGNOSTIC_CODES`
  ([`packages/dsl/src/diagnostic-codes.ts`](packages/dsl/src/diagnostic-codes.ts)), which consumers
  switch on instead of the message. A new kind of finding gets a code of its own, named as the
  suite's grammar says (`<subject>-<problem>`,
  [CONTRIBUTING.md](../../CONTRIBUTING.md#finding-codes)), a row in the
  [DSL README](packages/dsl/README.md#diagnostics)'s table and in the `storm-dsl` skill's
  diagnostics catalogue, and a case in
  [`diagnostic-codes.test.ts`](packages/dsl/test/diagnostic-codes.test.ts) for each place that
  reports it; a message may be reworded, but renaming or removing a code is a breaking change.
- Pins follow the suite's rule. **Exception:** consumer-shared third-party runtime libs (`zod`;
  `diagram-js`/`didi`/`tiny-svg`) are `peerDependencies` with **caret ranges** so consumers can
  dedupe against a single copy, mirrored by an exact `devDependency`, with the bundling apps
  declaring the exact version.
  [`peer-dependencies.sync.test.ts`](packages/renderer/test/peer-dependencies.sync.test.ts) fails
  when one of these exact versions falls outside the peer range (after a major bump, widen it:
  `"didi": "^11.0.0 || ^12.0.0"`). See
  [`.claude/rules/package-json-fixed-versions.md`](.claude/rules/package-json-fixed-versions.md).
- The modeler's Claude skills ship as the **`event-storming-modeler` plugin**
  ([`plugins/event-storming-modeler/`](plugins/event-storming-modeler/)) via the suite's
  marketplace in [`.claude-plugin/marketplace.json`](../../.claude-plugin/marketplace.json):
  `event-storming` for domain work, `storm-dsl` for the `.storm` text format (grammar, coordinates,
  round-trip, diagnostics). Install once with `/plugin marketplace add Miragon/modeler-suite` and
  `/plugin install event-storming-modeler@modeler-suite`; the skill files are readable directly
  under `plugins/event-storming-modeler/skills/` either way. The plugin's `version` lives in its
  `plugin.json` only.
- The renderer implements the collaborative-modeler contract 1.5
  [`@miragon/modeler-api`](../../packages/api/README.md)
  (`createCollaborativeModeler` / `createCollaborativeViewer`, notation `event-storming`, in
  [`packages/renderer/src/collaborative/`](packages/renderer/src/collaborative/)); its conformance
  kit runs in `npm run event-storming test:browser`, with every harness hook (`moveElement`,
  `openInteraction`, `interactionState`, `commitInteraction`, …), so a skip or an advisory fails
  the suite. The DOM-free packages may take only type-only imports from the contract (Oxlint and
  dependency-cruiser). The elements surface lists stickies only, with their live box
  (`elements.bounds`): their ids survive a save and re-open because the serializer writes `(id …)`
  back whenever the parser would not derive the same id at that line, and so do notes and drawings
  (`(id …)` since the Orca editor's merge keys elements by id); arrows have no id grammar and
  are keyed by their ends. New sticky ids are `<prefix>_<8 random [0-9a-z]>` (`allocateId`, e.g.
  `event_k3x9q2ab`), so stickies two peers add at the same time do not collide. `contentBounds()`
  (on the contract instances and on `Modeler`/`Viewer`/`NavigatedViewer`) is the tight box around
  what the board draws, `boardBounds.contentBounds(0)` (every shape, a hotspot's tilt and every
  arrow annotation, measured on a 2D canvas so no zoom changes it, and drawn with
  `text-rendering: geometricPrecision` so that the drawn text does not change with the zoom either),
  or `undefined` while the board has no element. An annotated board is imported only once the
  annotation font has loaded, imports staying in call order, so every fit on import measures it in
  that font. An import first ends a running drag without applying it (`cancelGesture` in
  `EventStormingBaseViewer`, when called and again after any wait, for the annotation font or
  for a running user action and the step it scheduled; `clear()` too):
  `dragging.cancel(false)` as Escape does, and the drawing handles' point drag, which also ends on
  `shape.remove`, so no release lands on a removed shape, on any command before its release (an
  undo or redo, whose change the release would write over), on Escape aimed at the canvas (which
  the press on a handle focuses) and on the read-only lock (#493) without a commit, and after a
  command, Escape or the lock it traps its release's click, so the drawing stays selected; a line
  the draw tool holds ends with the tool and without a drawing
  (`endLine`, #243; Escape commits one of two points or more), and while it is held
  `EventStormingKeyboard` takes the keys that start a gesture at the pointer (L, E, C, Cmd/Ctrl+V)
  without acting (`holdsLine`), and while a point drag runs these, the arrow keys and Cmd/Ctrl+D
  (`isDraggingPoint`, #375); the palette's armed lasso tool
  (`lasso.selection`) and the draw tool before its first point stay armed, and a pan (diagram-js's
  `MoveCanvas`, outside the dragging service) keeps running. `eventStormingGestures`
  ([`packages/renderer/src/gesture/`](packages/renderer/src/gesture/)) knows the gesture, the
  drag that starts and the user's action. A drag whose `drag.init` still runs (an open label
  editor commits there, and a host may import from that commit's change listener) is refused at
  the end of that `drag.init` instead of cancelled (`refuseStart`): diagram-js activates a resize,
  create or append right after its init, which throws on a drag cancelled inside it. A user
  action runs from the start of each command (`commandStack.execute`, `revert` for an undo) until
  the handler that ran it has returned, a microtask later (a selection listener runs inside a
  delete or an undo, a keyboard create selects its sticky and opens its editor after the command,
  a press that commits a label starts its drag), while diagram-js activates a drag, from
  `drag.start` until `Dragging.move` has returned, a microtask later (it clears the selection
  there, then reads the drag once more), through a drop, from `drag.end` until
  `drag.ended` or `drag.canceled` (a drawing's point drop while its command applies), and while a
  step it scheduled holds it (`holdAction`: the append's kind chooser or label editor). A
  `destroy()` from any listener while the handler of the user's input goes on with the board
  (after a diagram-js drag's init, start, drop, cancel or cleanup, a command, or the start or end
  of a drawing's point drag) tears the board down once that handler has returned
  (`tearDownAfterHandler`, #346, #380, #373), one from the selection listener that
  `elements.reveal` or an import's clear calls once that call has returned (`SelectionListeners`,
  #415), and the selection the cancelled drag brings back reaches no host listener; no delivery
  calls a listener after `destroy()` or one an earlier listener of it unsubscribed
  (`CollaborativeEventStorming.browser.test.ts`). An import
  called during an action, from a host's change or selection listener, waits for its end
  (`actionEnded()`), so
  no step of the action, also diagram-js's `SelectionBehavior` after a drop, sees a replaced board
  ([#248](https://github.com/Miragon/modeler-suite/issues/248),
  [#305](https://github.com/Miragon/modeler-suite/issues/305)). An import or a clear called while
  a drag activates (a host's selection listener, which diagram-js calls at the start of every drag
  but a lasso, also with nothing selected) asks for `endOnceActivated` instead of
  cancelling: the drag ends as `drag.canceled` at the activation's own first move, its last step,
  which then reaches no other listener, and the import runs after the activation
  ([#336](https://github.com/Miragon/modeler-suite/issues/336)); a `clear()` does not wait, and a
  drop is never cancelled by it (diagram-js would throw inside its own end of the drag): it ends
  as a drop unless something was selected before the drag, since the clear removes the moved
  shape, and `SelectionBehavior` then throws and the drag ends as `drag.canceled`. The kind
  chooser an import closes reopens on the sticky with the same id while it is still blank; a label
  editor an import closes reopens on the element with the same id (a note created since the last
  import keeps its id through the `(id …)` the serializer writes; one that comes back without it
  is found in its place). The
  contract's optional `interaction` reads the same service (true from diagram-js's first drag move
  or a point drag's first move until the end; an armed tool, a pan and a line the draw tool holds
  point by point are none, #243, and a drag that an import or a clear from the selection listener
  ends at its start is never reported, #336), and `appearance` lists `EVENT_STORMING_THEMES`
  ([`packages/renderer/src/theme/themes.ts`](packages/renderer/src/theme/themes.ts)), which mirrors
  `eventStormingNotation.themes` (`["light"]`) of the DSL's `./notation` entry, the one list both
  apps and the VS Code theme bridge read, and writes `data-cd-theme="light"` and
  `data-cd-kontrast="hoch"` on the `.event-storming-container`; the renderer's high-contrast rules
  follow the nearest mode carrier (`@scope`), so a request holds on a page in another mode. A view
  change (`setViewState`, a host's fit, scroll, zoom) never commits an open label editor: it stays
  open and follows its element (contract L5).
- Contributor notes for this modeler in [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Design system (mandatory)

All UI/visual work follows the Miragon product design system (the `miragon-brand:modeler-tool-design`
skill; see the suite's [`AGENTS.md`](../../AGENTS.md#design-system-mandatory)). Here:

The design-system files are vendored **unchanged** from that skill (design system 1.27.0) into
[`packages/renderer/src/theme/`](packages/renderer/src/theme/): `cd-tokens.generated.css`,
`cd-tokens.generated.json` and `cd-canvas.css`, all three byte-identical. Never edit or reformat
them (Prettier-ignored, marked `linguist-generated`) and never fork a hex value: re-copy all three
with `brand-assets.mjs` (root `.miragon/brand-assets.yaml`) to update, and run
`npm run event-storming test`.
[`event-storming.css`](packages/renderer/src/assets/event-storming.css) starts with
`@import '../theme/cd-tokens.generated.css' layer(event-storming-tokens)`, then `diagram-js.css`,
then `cd-canvas.css` (unlayered, so its `--bio-*`/`.djs-parent` mapping beats diagram-js's
defaults); both apps get the tokens through the renderer CSS and import no token file themselves.
Drift tests: [`packages/renderer/test/theme.sync.test.ts`](packages/renderer/test/theme.sync.test.ts)
(import order and layer, the header, the sha256 of each file below its header against the release,
the JSON roles against the CSS so a partial re-copy fails,
every `MIRAGON` value in [`palette.ts`](packages/renderer/src/theme/palette.ts) against its `--cd-*`
token, no colour literal and no fixed palette token in `event-storming.css` (it reads the
`--cd-ui-*` roles only), no `style dark` rendering, overlays below the palette, palette rules scoped
away from the shell, and the notation contrast: the text colour `StickyFill.textColor` picks 4.5:1 on every
kind fill and on the review skill's note colours, arrows, sticky borders and the provisional
sticky's dashed border 3:1 on the canvas ground, arrows in `kontur` and their annotation in
`text-leise`, colour literals only in `palette.ts` and `draw/styles.ts`) and
[`apps/vscode/test/tokens.sync.test.ts`](apps/vscode/test/tokens.sync.test.ts) (the shell's `SHELL`
sizes against the vendored `shell` group). The canvas drawing keeps literal light colours in its SVG
attributes (`draw/styles.ts`), never a `var()`. The sticky colours are the modeler's own: each
border keeps its fill's hue, dark enough for 3:1, and a new kind's colours must pass the same test.
Text on a fill the user sets (`(color …)`, any CSS colour) is black or white, whichever contrasts
more ([`draw/contrast.ts`](packages/renderer/src/draw/contrast.ts), guide §10.6). The DSL's
`style dark` stays in the board config for the round-trip, but nothing renders it (guide §10.7).

**Chrome = `@miragon/modeler-shell`, in both apps.** The VS Code webview mounts the board's IDE
editor ([`apps/ide-editor/src/editor.ts`](apps/ide-editor/src/editor.ts), an
`IdeEditorDefinition` of `@miragon/modeler-shell/ide`) on `vsCodeEditorHost()`
([`main.ts`](apps/vscode/src/webview/main.ts)), with the shared Miragon
modeler chrome on the `ide` host (menu, palette skin, chrome tooltip, zoom panel and keys, fit,
problems pill, status box, empty-file hint, theme bridge, key interception); the extension host
runs on the shell's document plumbing (below). The web app
([`apps/webapp/src/main.ts`](apps/webapp/src/main.ts)) runs on the shell's `startWebModeler`
(`@miragon/modeler-shell/web`) on the `web` host: the same chrome plus the web column (File group,
"Share" as primary action, legal line, toasts, problems list, start screen, page-wide drop zone),
and the share link, the replace-with-undo, the file keys and the exports are the shell's; the app
keeps the board's menu, its JSON export, its open-error text and
[`board-canvas.ts`](apps/webapp/src/board-canvas.ts), the `WebCanvas` around the `Modeler`; its `index.html` stays `data-cd-theme="light"` and the Vite
config writes the shell's `webHeadMarkup` (light only: one theme-color and the contrast line).
Stylesheet order in both: fonts, the renderer (tokens, diagram-js, canvas mapping),
`@miragon/modeler-shell/shell.css` last; neither app has a stylesheet of its own. Both take the
board's menu entries (Level, Type captions, "Aggregates…", the exports, "Keyboard shortcuts…") and
its shortcut groups from the renderer (`boardMenu`, `boardShortcuts`,
[`packages/renderer/src/board-menu/`](packages/renderer/src/board-menu/)), which mirrors the
shell's types structurally; a sync test in apps/vscode pins the mirror against the shell. The
shell draws the dialog: "Keyboard shortcuts…" calls `shell.showShortcutsDialog(boardShortcuts(shell))`
(the web app with `{ fileKeys: true }`), the shell puts its own zoom and fit rows into the View
group and leaves the renderer's out, and the kit's `shortcutsDialog` case checks the rest.
"Aggregates…" ([#116](https://github.com/Miragon/modeler-suite/issues/116)) ends the Model group
only while the board has a named aggregate, also on a read-only canvas
(`keepEnabledWhenReadOnly`), so both apps build the menu again after every import and command
(`shell.menu.setGroups`). An aggregate whose label is still the placeholder a new sticky of any
kind gets ("Aggregate", "Aggregate 2", or "Domain Event" on a sticky retyped to an aggregate, since
a retype keeps the label) counts for nothing, as it is no label suggestion, also where a board
means the name ("Policy" on an aggregate; "Insurance Policy" counts), and so does an empty one,
which the `.storm` file stores as "Aggregate" (`isPlaceholderLabel` of the schema model, one rule
for the aggregates, the suggestions and the spelling-variant dots). It opens the shell's
`openShellDialog` through the renderer's `eventStormingAggregates.showDialog`
(`{ container: shell.root, openDialog }`,
[`packages/renderer/src/aggregates/`](packages/renderer/src/aggregates/)):
`groupByAggregate` of the schema model (DOM-free, arrows only, names by `normalizeLabel`, no
placeholder-labelled aggregate) as a table with a row group per aggregate, each line a command and
the events after it, drawn by the renderer with its own `.event-storming-aggregates` rules in
`event-storming.css`. A name closes
the dialog, then selects and reveals its stickies inside `freeArea.insets` and focuses the canvas;
no command runs, so neither the history nor the `.storm` text changes. The renderer draws no
shortcuts dialog of its own since 0.9.0 ([#262](https://github.com/Miragon/modeler-suite/issues/262)):
a host without a mounted shell opens the shell's standalone
`showShortcutsDialog(boardShortcuts(chrome), { container })`, and `theme.sync.test.ts` fails
on a shortcuts rule in `event-storming.css`. The
renderer's own palette rules apply only to `.djs-palette:not([data-chrome='palette'])` inside
`.event-storming-container`, so a shell-skinned palette wears the shell's look alone and another
diagram-js palette on the page keeps its own. **Renderers never import the shell**: only
the apps (and `e2e/`) do; `packages/*` reaching `@miragon/modeler-shell` fails Oxlint and
dependency-cruiser. Both pass the shell's fit insets as `freeArea: { insets }` (the modeler-api
factory option, for keyboard creation from the palette) and connect with
`connectDiagramJs(shell, diagram, { modeler, isEmpty })`, so the shell
fits to the renderer's `contentBounds()` (the webview passes its contract instance, the web app
its `Modeler`); the webview runs on `createCollaborativeModeler` (the tested contract path) and toggles
the renderer's `eventStormingReadOnly` lock together with `shell.setReadOnly`, both with the
shell's `INVALID_STATUS_DELAY_MS` for an invalid file (the spelling-variant dots stay while the
text is typed, #494), the web app keeps the canvas's undo keys and replaces a board with an undo
toast instead of a confirmation.
**Document plumbing** is the shell's ([#46](https://github.com/Miragon/modeler-suite/issues/46)):
[`boardEditor.ts`](apps/vscode/src/boardEditor.ts) registers the custom editor with
`registerModelerEditor` of `@miragon/modeler-shell/vscode/extension` (the webview HTML and CSP,
the theme bridge, sync, echo suppression, minimal line edits, undo through the document, "Insert
example", the problems pill, Show in Problems view), handing it the descriptor's
`withExampleInserted`, the `BoardDiagnostics` of [`diagnostics.ts`](apps/vscode/src/diagnostics.ts)
(the shell's `NotationDiagnostics` on `eventStormingNotation`: the parser's findings as warnings
with their codes, so the pill counts no errors; a board's entry lives only while its board editor
is open), the export
and `presence: { cursors: true }` (designIQ's live presence with pointers, the shell's API.md); the webview's half is `connectDocumentSync` inside `vsCodeEditorHost`, whose
`exportText` is the contract's `exportText()`. An edit VS Code refuses (a read-only file) brings the document's text back to the
canvas. The options that need no `vscode` live in
[`boardEditorOptions.ts`](apps/vscode/src/boardEditorOptions.ts), which the e2e page also
registers against the shell's host stub (`?host`, `e2e/tests/vscode/document-sync.spec.ts`).
**PNG export** is `svgToPng` of `@miragon/modeler-shell/export` in both apps (through the web
app's `startWebModeler` with `pictureBackground`, `BoardPicture.png` in `apps/ide-editor/src/io.ts`, whose
Blob the host encodes): 2× on `COLORS.paper` (#F9F7F7,
`hell['--cd-ui-grund']` as guide §10.7 names it for a notation without a plot; both apps' unit
tests pin it to the vendored tokens), the 4× variant on `"transparent"`, Geist inside the picture.
The web app lets the shell read the page's own faces and warns with a toast when Geist could not be
embedded ("Exported … in a system font."); the webview cannot fetch (its CSP has no `connect-src`),
so [`geist-faces.ts`](apps/ide-editor/src/geist-faces.ts) passes all five Geist subsets as
`data:` URLs, which the `?dataurl` plugin of [`esbuild.mjs`](apps/ide-editor/esbuild.mjs)
inlines (the e2e webview page has the same plugin in its Vite config, and
`scripts/third-party-notices.mjs` builds from the config's `host` and `web` options). A fallback
travels to the extension host as `fontFallback` on the `export` message, and the host warns in a
notification after it saved the file. A rejection shows the app's own words ("Couldn't export the
board as PNG. Try again, or export it as SVG."), never the shell's `error.message`; the webview's
SVG and JSON exports do the same ("Couldn't export the board as SVG. Try again.") and log the
error to the console. The VSIX ships `apps/vscode/THIRD_PARTY_NOTICES.md`, generated from the
bundles (`npm run notices -w modelers/event-storming/apps/vscode`; a unit test fails when it is
stale); the web bundle keeps the shell's Lucide/Feather legal comment.

Reference implementation in this modeler: tokens
[`packages/renderer/src/theme/palette.ts`](packages/renderer/src/theme/palette.ts) · canvas
colours [`packages/renderer/src/draw/styles.ts`](packages/renderer/src/draw/styles.ts) · in-canvas
chrome [`packages/renderer/src/assets/event-storming.css`](packages/renderer/src/assets/event-storming.css)
· board menu and shortcut groups
[`packages/renderer/src/board-menu/`](packages/renderer/src/board-menu/) · web app
[`apps/webapp/src/main.ts`](apps/webapp/src/main.ts) · IDE editor
[`apps/ide-editor/src/`](apps/ide-editor/src/) · VS Code webview
[`apps/vscode/src/webview/`](apps/vscode/src/webview/).
