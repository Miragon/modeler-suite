# AGENTS.md

TypeScript modeler for the [Team Topologies](https://teamtopologies.com/) notation (the four team
types, the three team-interaction modes, and flow-of-change), built on
[diagram-js](https://github.com/bpmn-io/diagram-js) (MIT). Shared core for two targets: a web app and
a VS Code extension.

This modeler is `modelers/team-topologies` in the Miragon modeler suite. The suite's
[`AGENTS.md`](../../AGENTS.md) holds the rules for every modeler (setup, commands, commits and
signing, exact pins, releases, the design system, the contract and shell boundaries); this file
adds what is special to Team Topologies. Run its scripts from the repository root as
`npm run team-topologies <script>`, or as `npm run <script>` inside `modelers/team-topologies`.

## Design system (mandatory)

All UI/visual work follows the Miragon product design system (the
**`miragon-brand:modeler-tool-design`** skill; see the suite's
[`AGENTS.md`](../../AGENTS.md#design-system-mandatory)). Here:

The design system **1.27.0** is **vendored** from that skill, byte-identical:
[`packages/renderer/src/theme/cd-tokens.generated.css`](packages/renderer/src/theme/cd-tokens.generated.css),
`cd-tokens.generated.json` and `cd-canvas.css`. Do **not** fork or reformat them; re-copy all three
with `brand-assets.mjs` (root `.miragon/brand-assets.yaml`) to update. The drift test
(`packages/renderer/src/theme/theme.sync.test.ts`) compares them with `.miragon/brand-assets.sha256`
and also checks that
[`palette.ts`](packages/renderer/src/theme/palette.ts) (the pure-TS mirror for canvas colours) and the
vendored files agree and that `team-topologies.css` reads only `--cd-ui-*` roles (the dialogs'
primary button alone takes the fixed blue and white, guide §8) and, built, keeps the tokens in the
cascade layer `team-topologies-tokens` (so a host page's own tokens win) with `cd-canvas.css`
unlayered.
`apps/vscode/src/tokens.sync.test.ts` pins the shell's sizes (`SHELL`) to the JSON's `shell` group.

**Chrome:** both apps run on [`@miragon/modeler-shell`](../../packages/shell/README.md):
the VS Code webview on its IDE host, the web app on the shell's `startWebModeler` (`./web`) around
a `TopologyCanvas` (`apps/webapp/src/topology-canvas.ts`). Shared: menu, palette skin, zoom
panel and keys, fit, problems pill, status box, empty-file hint, legend and inspector slots, the
Keyboard shortcuts dialog, the PNG export,
`themes: ["light"]` until the shared dark mode (VS Code: theme bridge and the hint's "Insert
example"; web: the hint after "New diagram" without it, Share as primary action, legal line,
toasts, problems list, start screen, drop zone and the head markup from `vite.config.ts`). The
themes are one list, `themes` of the notation's descriptor (`teamTopologiesNotation` of
`@miragon/team-topologies-schema-model/notation`), which both apps, the extension's theme bridge
and the contract's `appearance.themes` read; the renderer's `TEAM_TOPOLOGIES_THEMES` is that list
(the web app's Vite config reads the descriptor from the schema model's `dist`, so the web app's
`build` and `dev:app` build the schema model first). The
renderer implements the canvas rules it asks for (keyboard creation, the `ttReadOnly` lock, no zoom
keys, `undoRedoKeys: false` in VS Code) and the `@miragon/modeler-api` contract
(`createCollaborativeModeler`, with the 1.5 surfaces `interaction` and `appearance`; an `importText`
made while a user action runs waits until it has finished, #248, #285, #305, #336: a drop, an
append, a keyboard create, a label commit or any other command, or the start of a drag,
`collaborative/user-actions.ts`; a `destroy()` from any listener while the handler of the user's
input goes on with the diagram (after a drag's init, start, drop, cancel or cleanup, or a command)
tears the diagram down once that handler has returned (`tearDownAfterHandler`, #346, #380, #373),
one from the selection listener that `elements.reveal` or an import's clear calls once that call
has returned (the kit's `SelectionListeners`, #415), the selection the cancelled drag brings back reaches no
host listener, and no delivery calls a listener after `destroy()` or one an earlier listener of it
unsubscribed; its
conformance kit and the 1.5 cases the kit plans run in `npm run team-topologies test:browser`). The
shell's own conformance kit runs in the e2e projects `webapp` and `vscode-webview`; their WebKit
twins `webapp-webkit` and `vscode-webview-webkit` run only the focus hand-back cases.

The text editor's document plumbing is the shell's too:
[`diagramEditor.ts`](apps/vscode/src/diagramEditor.ts) registers the `.tt`/`.ttm.json` editor with
`registerModelerEditor` of `@miragon/modeler-shell/vscode/extension` (sync, echo suppression,
minimal line edits, undo through the document, "Insert example", the problems pill), handing it
`withExampleInserted`, the Problems view's diagnostics (the shell's `NotationDiagnostics` on the
descriptor's findings, errors and warnings with their codes), the export,
`presence: { cursors: true }` (designIQ's live presence with pointers, the shell's API.md)
and the save participant that has the webview commit a field still being typed in (`flush`, then
the edits it queued) before VS Code saves. The webview's half is `connectDocumentSync`, which the
`.tt.png` editor ([`TtPngEditorProvider.ts`](apps/vscode/src/TtPngEditorProvider.ts), a binary
custom editor of its own, outside the plumbing as decided in #170) speaks too; `diagramPanels.ts`
renders its webviews, the same document the plumbing writes for the text editor (a test compares
the two), and sends the Command Palette commands to the focused diagram of either editor. The
options that need no `vscode` live in
[`diagramEditorOptions.ts`](apps/vscode/src/diagramEditorOptions.ts), which the e2e page also
registers against the shell's host stub (`?host`, `e2e/tests/vscode/document-sync.spec.ts`); the
unit tests run the extension against the same stub (`apps/vscode/src/__mocks__/vscode.ts`).
A canvas change VS Code refuses (a file opened read-only) goes back on the canvas, and the
plumbing counts the problems after every change, the canvas's own edits included.

**Notation colours:** the team-type and interaction-mode fills and strokes in
[`packages/schema-model/src/notation.ts`](packages/schema-model/src/notation.ts) are the **official
notation** (Team-Shape-Templates) and stay as they are, for fidelity to the official templates. A
document never carries them: it serializes only an element's optional `fill` / `stroke` override.
The official strokes below the guide's 3:1 for non-text elements on the canvas ground are an
accepted exception (decided 2026-10-24 in #94). The guide records it in §10.6 since release
1.22.0. It also covers the notation's own icons, which
draw the same strokes on the chrome's surfaces in the palette and the legend.
The notation's contrast tests check every notation colour pair against the vendored tokens: label
text at least 4.5:1 on its fill in `draw/label-layout.test.ts`, structural strokes at least 3:1 on
the canvas ground in
[`packages/renderer/src/draw/underlay.test.ts`](packages/renderer/src/draw/underlay.test.ts), which
lists exactly the exempt official strokes (`packages/renderer/test/support/notation-contrast.ts`
keeps them and the tokens for all three tests), so a new colour cannot slip below unnoticed. Under
`data-cd-kontrast="hoch"` each exempt stroke lies on an underlay in `--cd-ui-kontur` (decided in
#213, guide §10.6 since release 1.27.0): the element's fill carries it as a 2px wider stroke with
the class `cd-c-unterleger-hoch` of `cd-canvas.css`, and the contour is drawn above it
([`draw/underlay.ts`](packages/renderer/src/draw/underlay.ts)), on the canvas and in the icons of
palette, legend and inspector (`draw/palette-icons.ts`). Without high contrast and in the export
(which drops every `cd-c-*` class) the underlay is `stroke: none`; a stroke the user set gets none.
`underlay.test.ts` checks that the renderer underlays exactly the exempt strokes and that each
reaches 3:1 on its underlay, `draw/palette-icons.test.ts` the same for the icons. The design system
covers everything else (chrome, typography, accent/selection, neutrals, the app icon).

## Packages

The workspaces are `packages/*`, `apps/*` and `e2e` of this folder. Internal
`@miragon/team-topologies-*` dependencies pin the current version of that workspace package (npm
still links them to the local workspace); how a release keeps them in step is in the suite's
[docs/ci-and-releases.md](../../docs/ci-and-releases.md).

| Package                                 | Purpose                                                                                                                                                                                                            | DOM |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --- |
| `@miragon/team-topologies-schema-model` | Types, `Topology`, the notation spec, Zod validation, migrations, JSON serialization, the PNG embedding; `./notation`: the descriptor; `./interactions`: the teams an interaction connects, without zod and nanoid | no  |
| `@miragon/team-topologies-operations`   | The engine and reading of a `.tt` for a host without a canvas, from designIQ; `./reading` without zod and nanoid, `./findings`                                                                                     | no  |
| `@miragon/team-topologies-renderer`     | diagram-js bootstrap, renderer, viewer/modeler, import/export, CSS, menu, legend rows, dialogs                                                                                                                     | yes |
| `@miragon/team-topologies-ui` (private) | the React inspector for the chrome's inspector slot                                                                                                                                                                | yes |
| `apps/webapp`                           | Vite demo editor on the modeler shell's `startWebModeler`                                                                                                                                                          | yes |
| `apps/vscode`                           | VS Code extension: custom editor for `.tt`/`.ttm.json`                                                                                                                                                             | yes |

**P1, the DOM boundary:** the DOM-free packages (`schema-model`, `operations`) must **never** import
`diagram-js`/DOM libraries (`tiny-svg`, `min-dom`) or use the DOM (`window`/`document`). Enforced
twice, by Oxlint (`no-restricted-imports`/`no-restricted-globals`) **and** `dependency-cruiser`, so a
violating import fails `npm run team-topologies lint` and `npm run team-topologies depcruise`.

What the modeler puts into a host's chrome, apart from the inspector, is the renderer's, so every
host gets it from npm (designIQ as well as the two apps): `diagramMenu` (Model, Export, Help),
`diagramShortcuts` (the groups the shell's shortcuts dialog shows), `renderLegend` / `legendGroups`
and `createTitleDialog`, typed structurally like the shell (README "Around the canvas") and styled
by `team-topologies.css`. `apps/webapp/src/chrome.sync.test.ts` pins that mirror to the shell's key
labels and types.

The Keyboard shortcuts dialog and the PNG export are the shell's, in both apps:
`shell.showShortcutsDialog(diagramShortcuts(shell, options))` (its View group starts with the
chrome's own zoom rows and leaves out the renderer's) and `svgToPng` of
`@miragon/modeler-shell/export` on the background of guide §10.7, `hell['--cd-ui-grund']` of the
vendored tokens (no plot). The web app reads the Geist faces from its stylesheet; the webview
passes all five as `data:` URLs through its `?dataurl` esbuild plugin (the CSP has no
`connect-src`), also for the `.tt.png` editor, which adds its diagram chunk to the shell's PNG.
`onFontFallback` becomes a warning toast in the web app and a warning notification in VS Code
(`fontFallback` on the `export` and `pngResponse` messages). The renderer's `saveSVG` draws no
sheet behind the diagram, so an SVG is transparent and only the PNG fills a background.

The `ui` package is consumed from source only (no build, not published). It holds the inspector
(React, mounted into the shell's inspector slot) and `makeRoomForLegend`, ships its styles as
`@miragon/team-topologies-ui/ui.css` (role aliases, buttons, fields, the inspector's content; where
it sits is the host's), and must never import from `apps/**`; `schema-model` and `renderer` must
never import it. No package imports `@miragon/modeler-shell`: only the apps mount it (all enforced
by `dependency-cruiser`, the shell ban also by Oxlint, so the pre-commit hook catches it;
`schema-model` takes only types from `@miragon/modeler-api`).

## Architecture

The modeler follows the suite's [architecture rules](../../docs/architecture/rules.md) with no
exception: every break counts. What it looks like:

- The schema model's data is read-only; `Topology` (`Topology.of(document)`) reads the teams of a
  type, the teams an interaction connects (the rule is `src/interactions.ts`, the entry
  `./interactions`), the lanes a platform serves through a stack besides (`src/lane-stacks.ts`, the same
  entry) and the annotations whose connector the canvas drops, finds the colliding ids
  and makes a changed diagram. The schema model also holds the PNG
  embedding of a diagram that the extension host and the IDE editor share.
- The schema model's `./notation` entry is the `NotationDescriptor` (`teamTopologiesNotation`):
  names, the suffixes, the themes, the example, `newModelText`, the merge, the findings with their
  codes and ranges, and the outline. Hosts take what they know of the notation from there, never
  from the renderer. Its tests run the contract's merge kit and the notation kit but for the case
  that asks an inserted example to start with the text it went into, which a canonical JSON file
  cannot do: that case is pinned as failing in `packages/schema-model/test/notation.test.ts`.
- The operations package ([README](packages/operations/README.md)) edits a diagram with operations and
  reads it, on the kit `@miragon/modeler-operations` and the schema model. Its engine, reading and
  copied tests came from designIQ, so a line of them changes only for a reason of
  [moved as measured](packages/operations/README.md#moved-as-measured). Which teams an interaction
  connects is the schema model's `./interactions` alone: neither the engine nor the reading holds a
  copy, so a change of that rule changes the engine's answers and this package's goldens with it.
  The same goes for the lanes a platform serves through a stack (`lanesStackedAbove`, which the
  engine asks in `src/engine/served-lanes.ts` alone) and for the widest gap in one
  (`MAX_LANE_GAP`). The numbers lanes stand on, those of the tt-format skill's
  `references/layout.md`, are `src/engine/lane-grid.ts`'s. A batch on lanes works out its stacks
  as one drawing (`src/engine/lane-batch.ts`) before the placement pass, which leaves them there.
  `src/reading` stands below `src/engine`; the `./reading` entry loads the kit and `./interactions`,
  neither zod nor nanoid, and the findings, which need the whole schema model, are the `./findings`
  entry's. Neither loads the engine (`test/built-entries.sync.test.ts` loads the built files). It
  takes nothing of the renderer, and neither the renderer nor an app imports it (S8). Its Vitest
  project `operations` runs in plain Node with the kit, the contract and the schema model from
  source, and the kit's checks run on the engine in `test/engine.conformance.test.ts`.
- The renderer builds on `@miragon/modeler-diagram-js` (the edit lock, the palette toolbar and
  tooltip, the property command, the key scope, the shortcut chips, the contract's plumbing). Its
  folders stand in layers, named in [`.dependency-cruiser.cjs`](.dependency-cruiser.cjs): theme,
  model and read-only ← draw ← the services (io, modeling, rules, behaviors, copy-paste, zorder,
  keyboard, legend, chrome) ← label editing ← context pad and palette ← viewer ← collaborative. A
  folder is used through its `index.ts`; a new folder needs its place in a layer. Only
  `TtModeling` writes an element's properties, with one method per intent.
- No app imports another app's files but the IDE editor's main entry, which sets Zod up for the
  webview's CSP itself. The extension's diagnostics are the shell's `NotationDiagnostics` on the
  descriptor; the e2e pages load the apps through their `exports`.
- The web app is the shell's `startWebModeler` around a `TopologyCanvas` (import and export as the
  diagram's compact JSON, the file reading and the import warnings, each with its element's label),
  started by `TopologyWebApp` (`topology-web-app.ts`), which adds what only this app has: the
  inspector, the title dialog, "Restore previous diagram" and its own keys (`app-keys.ts`: "?",
  undo and redo from a chrome control, the field Cmd/Ctrl+S left gets the focus back). The shell
  options keep its behaviour: the `#d=` lz-string link (`LzStringLinkCodec`, `link.longestHash`,
  `link.keepsBrokenLink`), the browser's copy and the previous diagram under the keys of earlier
  versions (`BrowserDiagramStore` in `persistence.ts`, which keeps the own diagram while a link
  shows another until that one is edited), `tabTitle`, `downloadName` (the umlaut-aware
  `FileName.stem`), `problems: "import-until-removed"` and the app's own words (`texts.ts`).
- The e2e suite runs on the suite's Playwright preset (`tooling/playwright.mjs`, plus the WebKit
  project of the webview's focus hand-back cases), its test pages on `VsCodeWebviewTestPage` and
  `OrcaEditorTestPage`, and its specs reach the hosts through the shell's page objects
  (`WebAppPage`, `VsCodeWebviewPage`, `OrcaPage`) and kit hooks (`ShortcutsDialog`, `LabelEditor`,
  `CodeEditor`). What is left in `e2e/tests/support/` is the modeler's own: the diagram's
  gestures, documents, PNG checks and focus hand-back cases.
- Every function has an owner (C11): on module level stand only the workspaces' entries (the schema model's factories, `canonicalize`, the PNG embedding, the functions of `./interactions`; the renderer's `createCollaborativeModeler`, `saveSVG`, the palette icons, the type guards, `diagramMenu`, `createTitleDialog`; `makeRoomForLegend`), which delegate to a class or are a few lines alone, and the ui package's components and hooks. No class is a bag of static methods (`encapsulation/no-static-only-class`, which counts `static #private` members too): each holds what its functions had in common, given to its constructor. The schema model's work is `Topology` (`parse`, `empty`, `text`, `idProblems`) over `new DocumentParser(input).result()` and `new DocumentIdRules(document).problems()`, `new NewTopology(title).text()`, `DocumentCanonicalizer` on a `CanonicalCopier`, `new PngTextChunks(png)` (`withText`, `text`), `new TextProblems(text).all()`, `new ExampleInsertion(text).result()` and `new TopologyMerge(lastSynced, external, draft).result()`. The renderer's draw folder has `Colour` (an opaque hex colour: `Colour.ofHex(text)?.contrastWith(other)`), `new Underlay(templateStroke).carriesContour(ownStroke)`, `new LabelPlacement(element)` (`layout`, `textBox`), `TextMetrics`, a `PalettePreview` of a shape with its paint and `new IconMarkup(icon).svg(options)`; the chrome a `ModalDialog` that is the dialog itself and `DiagramMenuGroups` over the menu's actions; the io folder an `SvgSnapshot` of the canvas; the collaborative folder `CollaborativeMount`, `InteractionTracker` and `UserActions`; a helper of one class is its static method. Other instances in the same way: `new CanvasFocus(canvas).handBack(event)`, `new TextMetrics(style)`, `new Gesture(dragContext)`, the ui's `new ImeKeyPress(event)` and `new SelectionGlide(canvas)`; a factory that kept state in closures is a class (`CollaborativeMount` with the contract's surfaces as its members, `InteractionTracker` and `UserActions` listening from their constructors, `TtKeyboard`'s key handlers as its methods). The web app reads files with `new TopologyFile(file)`, names them with `new FileName(title).stem()` and its tab with `TabTitle`, keeps the legend's state in a `LegendPreference`; the IDE editor embeds the document with `new EmbeddedDocument(svg, text)`; the extension exports with `new ImageExport(uri).save(message)`, its commands are `new TopologyCommands(panels).register()`, its text editor `new TopologyDiagramEditor(context, diagnostics).register()` with a `WebviewFlushes` per webview, and the webview answers the host with `HostAnswers` on the mounted editor and reads the old legend key with `new LegacyWebviewState(api)`.
- Sizes: the sources stay within complexity 25, 100 lines per function, 500 per file and four parameters without a ceiling. More parameters become one object with `readonly` fields (`GlyphFrame` and `OutlinePaint` in the renderer, `ViewboxFit` in `TtViewport`); the constructors didi injects by position keep theirs behind `oxlint-disable-next-line max-params`.
- Every test is named after the file it tests (T1), one unit and one browser test per file. The renderer's browser tests sit in `packages/renderer/test/browser/` as `<file>.browser.test.ts` (`Modeler`, `CollaborativeTeamTopologies`, `TtBaseViewer`, `user-actions`, `TtPaletteToolbar`, which also holds diagram-js's hover tooltip that comes with the palette module, …; `conformance.browser.test.ts` is the contract's kit). The notation contrast checks are `draw/label-layout.test.ts`, `draw/underlay.test.ts` and `draw/palette-icons.test.ts`; drift tests end in `.sync.test.ts` (the theme, the tokens, the plugin checker, the release config, the docs' format page, the extension's contributions against what `activate` registers, and third-party notices).

## Commands

- `npm run team-topologies build`: packages (schema-model, operations, then renderer) ·
  `npm run team-topologies build:webapp` · `npm run team-topologies build:vscode`
- `npm run team-topologies build:orca`: the Orca plugin into `apps/orca/plugin/` (the editor
  definition the VS Code webview mounts too, `createDiagramEditor` in the private workspace
  `apps/ide-editor`, with the PNG export and the shared esbuild options, on `orcaEditorHost` with
  the descriptor's merge; released in lockstep, see
  the suite's [`CONTRIBUTING.md`](../../CONTRIBUTING.md#orca-plugins)) · `npm run team-topologies test:orca:docker`: the
  plugin in a real Orca in a Linux container; the e2e project `orca-editor` runs it in the shell's
  Orca stub
- `npm run team-topologies dev:webapp` (alias: `npm run team-topologies dev`) serves the webapp via
  [Portless](https://portless.sh) at a stable per-worktree
  `https://<worktree>.team-topologies-modeler.localhost` URL (Portless-derived from the git
  worktree; config in [`apps/webapp/portless.json`](apps/webapp/portless.json); needs Node ≥ 24 +
  the one-time setup in the suite's [`CONTRIBUTING.md`](../../CONTRIBUTING.md#dev-servers)).
  `npm run team-topologies dev:webapp:plain` for plain Vite on `:5181`. ·
  `npm run team-topologies dev:vscode`
- `npm run team-topologies test`: Vitest (unit, and the operations package) ·
  `npm run team-topologies test:browser`: renderer and the contract kit in Chromium ·
  `npm run team-topologies test:e2e`: Playwright,
  projects `webapp` and `vscode-webview` (ports `E2E_PORT`, `E2E_WEBVIEW_PORT`), and
  `webapp-webkit` and `vscode-webview-webkit` with the focus hand-back cases in WebKit
  (`npx playwright install chromium webkit` once)
- `npm run team-topologies test:vscode`: the packed extension in a real VS Code (Vitest project
  `vscode`, `apps/vscode/test-smoke/`, the shell's `./testing/vscode-electron`): open, edit, save,
  undo and the four default themes, screenshots in `test-results/vscode-smoke/`. Opt-in: it opens a
  VS Code window (on Linux without a display: `xvfb-run -a`) and downloads VS Code once into the OS
  cache. **Run it locally as `npm run team-topologies test:vscode:docker`** (the shell's
  `modeler-shell-vscode-docker`, needs Docker): the same test in a Linux container under
  `xvfb-run -a`, so no window opens and takes the user's focus; it runs `npm ci` in the container
  and copies `test-results/vscode-smoke/` back. This modeler's `package.json` declares the shell
  itself as a devDependency, at the workspaces' exact version; keep the pins equal.
  `VSCODE_VERSION` picks the VS Code (`stable`, `1.96.0`),
  `VSCODE_SMOKE_KEEP=1` keeps VS Code's logs (with Docker in `test-results/vscode-smoke/vscode-logs/`).
  Docker takes them as `--env` flags, given to the workspace since the alias passes no flag on:
  `npm run test:vscode:docker -w @miragon/team-topologies-modeler-workspace -- --env VSCODE_VERSION=1.96.0`.
  When CI runs it is in the suite's [docs/ci-and-releases.md](../../docs/ci-and-releases.md); see
  [`CONTRIBUTING.md`](CONTRIBUTING.md).
- `npm run team-topologies typecheck` · `npm run team-topologies lint` (Oxlint + typecheck)
- `npm run team-topologies format`: Prettier · `npm run team-topologies depcruise`: check the
  module graph

The packages are consumed from **source** (Vite/esbuild/tsconfig aliases), so the tests need no prior package build. The one exception is the web app's `vite.config.ts`, which reads the schema model's `./notation` entry from its `dist`: the web app's `prebuild` and `predev:app` scripts build the schema model first. `npm run team-topologies build` is for publishing the libraries.

## Releases

The packages and the extension (`miragon-gmbh.team-topologies-modeler`) are released through the
suite's release PR, all at one version but `packages/operations`, a component of its own that every
release of the modeler releases too; how they are versioned and why, what a new internal dependency
edge or workspace needs in the release configuration, and where they are published is in
[docs/ci-and-releases.md](../../docs/ci-and-releases.md). The jobs that publish the extension run
the VS Code smoke on the VSIX they upload (`VSCODE_SMOKE_VSIX`) before `vsce publish` /
`ovsx publish`. [`CHANGELOG.md`](CHANGELOG.md) in this folder holds the releases of the modeler's
shared version up to 0.13.2.

## Conventions

- Keep `schema-model` and `operations` strictly DOM-free (P1, above).
- JSON serialization must stay deterministic (sorted, rounded, version-stamped) so diffs and share
  URLs stay stable.
- Pins follow the suite's rule, the `peerDependencies` exception included. See
  [`.claude/rules/package-json-fixed-versions.md`](.claude/rules/package-json-fixed-versions.md).
- The modeler's Claude skills ship as the **`team-topologies-modeler` plugin**
  ([`plugins/team-topologies-modeler/`](plugins/team-topologies-modeler/)) via the suite's
  marketplace in [`.claude-plugin/marketplace.json`](../../.claude-plugin/marketplace.json):
  `team-topologies` for the method, `tt-format` for the file format plus its checker
  (`skills/tt-format/scripts/check.mjs`). The checker hand-mirrors `schema-model` (notation sizes,
  schema, serializer, the teams an interaction connects), so when you change those, update it;
  `packages/schema-model/src/plugin-check.sync.test.ts` and
  `packages/schema-model/test/plugin-check-interactions.sync.test.ts` fail on drift. Install with
  `/plugin marketplace add Miragon/modeler-suite` and
  `/plugin install team-topologies-modeler@modeler-suite`; the skill files are readable directly
  under `plugins/team-topologies-modeler/skills/` either way. The plugin's `version` lives in its
  `plugin.json` only.
- Contributor notes for this modeler in [`CONTRIBUTING.md`](CONTRIBUTING.md).
