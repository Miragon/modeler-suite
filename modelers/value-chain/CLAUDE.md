# CLAUDE.md

TypeScript library for viewing and editing value chain diagrams
(ARIS-style "Wertschöpfungskettendiagramme"), built on
[diagram-js](https://github.com/bpmn-io/diagram-js) (MIT) and styled by the Miragon design
system. Architecture mirrors the Wardley Maps modeler ([`modelers/wardley-maps`](../wardley-maps/CLAUDE.md)).

This modeler is `modelers/value-chain` in the Miragon modeler suite. The suite's
[`CLAUDE.md`](../../CLAUDE.md) holds the rules for every modeler (setup, commands, commits and
signing, exact pins, releases, the design system, the contract and shell boundaries); this file
adds what is special to value chains. Run its scripts from the repository root as
`npm run value-chain <script>`, or as `npm run <script>` inside `modelers/value-chain`.

## Packages

| Package                             | Purpose                                                                           | DOM |
| ----------------------------------- | --------------------------------------------------------------------------------- | --- |
| `@miragon/value-chain-schema-model` | Metamodel, Zod validation, migrations, stable JSON serialization; `./notation`    | no  |
| `@miragon/value-chain-operations`   | The engine and reading of a `.vc.json` for a host without a canvas, from designIQ | no  |
| `@miragon/value-chain-renderer`     | diagram-js bootstrap, renderer, modeler, import/export, CSS                       | yes |
| `apps/webapp`                       | Vite editor app on the shell's web host                                           | yes |
| `apps/ide-editor`                   | The diagram's IDE editor, mounted by `apps/vscode` and `apps/orca`                | yes |
| `apps/vscode`                       | VS Code extension: `*.vc`/`*.vc.json` custom editor (esbuild)                     | yes |
| `apps/orca`                         | Orca plugin: the same editor as an Orca custom editor                             | yes |
| `e2e`                               | Playwright: the webapp and the VS Code webview (shell kit, both)                  | yes |

**DOM boundary (P1):** `schema-model` and `operations` must never import diagram-js/DOM libraries
(`tiny-svg`, `min-dom`) or use `window`/`document`. Enforced twice: Oxlint
(`no-restricted-imports`/`no-restricted-globals`) and `dependency-cruiser`. The same two tools
keep `@miragon/modeler-shell` out of every package (only the apps mount the chrome) and let
`schema-model` take nothing but types from `@miragon/modeler-api`, but for its `src/notation/`,
which builds the descriptor on the contract's merge functions and `ModelOutline` (S6).

## Domain model

Persisted JSON (`schema-model`): `step` (chevron) and `orgUnit` (ellipse) elements +
`sequence`/`hierarchy`/`assignment` connections ("ist Vorgänger von" dashed with arrow /
"ist prozessorientiert übergeordnet" solid with arrow / org-unit assignment plain solid).
Hierarchy routing adapts to the sub-steps' arrangement (shared predicate
`isRowArrangement` in `VcLayouter`): a horizontal row gets vertical drops into the tops,
a vertical column gets the ARIS rake into the left notches;
`VcHierarchyRelayoutBehavior` re-routes the whole sibling group when the arrangement
flips. The relation/element-type matrix is enforced in `validateDocument` and in
`VcRules` (an org unit endpoint always resolves to `assignment`). While editing, the
truth lives as flat props on the diagram-js elements (`vcType`, `vcLabel`, `color`);
`businessObject` is only an import snapshot. The exporter rebuilds documents from
element props and validates via `validateDocument`.

Unknown keys on the document, `meta`, elements and connections survive load, every canvas edit
and serialization (vendor extensions); `bounds` and waypoints reject unknown keys, `vc-root` is a
reserved id (so are `__implicitroot…` and the names of `Object.prototype` members, which the
diagram-js element registry cannot hold), coordinates and sizes stay within ±1e9, and objects
and arrays nest at most 100 levels (`MAX_NESTING_DEPTH`, checked without recursion, on a stack of
the open containers only, with a `WeakMap` guard against shared and self-containing objects).
`documentIssues` reports every finding with its JSON path (the VS Code Problems view); of the
`__proto__` keys and the containers nested too deep, the first 100 in document order (a container
a JavaScript caller shares is checked again only where it lies deeper, so its findings may be
missing at its other places; the verdict stays the same).

## Renderer architecture (mirrors wardley-renderer)

- Class chain `VcBaseViewer` → `Viewer` → `NavigatedViewer` → `Modeler`; each overrides
  `_getModules()`. DI bootstrap via `new Diagram({ canvas, modules })`, lazily created.
- One feature per folder with an `index.ts` exporting a didi `ModuleDeclaration`
  (`__init__` for eager providers/behaviors, `__depends__` for stock diagram-js modules).
- `draw/VcRenderer` extends BaseRenderer at priority 1500; chevron geometry lives in
  `draw/geometry.ts`; visual constants in `draw/styles.ts`: ink and fill are the light
  `--cd-ui-text` / `--cd-ui-plot` roles read from the vendored `cd-tokens.generated.json`, 2px
  round strokes, labels 12px in `'Geist Variable', 'Geist', …` set on every text node (guide §4),
  as presentation values, so exports stay light. A shape's own `color` is its fill (guide §10.6,
  `draw/fill.ts`): the contour stays ink and the label is black or white, whichever contrasts
  more. Every label line carries the halo of the surface behind it (guide §10.1): the fill where
  the line lies mostly on its shape; a line that runs past the shape (`ShapeGeometry.holdsLine` in
  `draw/geometry.ts`) is ink with the `--cd-ui-grund` halo, whatever the shape's colour. A stored
  value the picker no longer offers (the former `hsl()` accents) keeps rendering. Known gap of
  keeping it: on the former Blue `hsl(205, 100%, 45%)` (`#0086E6`) neither label colour reaches
  4.5:1 (black 4.46:1, white 3.78:1); the other four former accents do. The picker
  (`COLOR_OPTIONS`) offers "Default", then the palette and status colours from the vendored
  tokens; `test/styles.test.ts` pins them. Labels drawn before the web font arrived are
  laid out again once it has. Tool and chrome icons are Lucide, inlined in `draw/lucide.ts`.
- `src/theme/` holds the design system's `cd-tokens.generated.css`/`.json` and `cd-canvas.css`,
  vendored unchanged; re-copy them with `brand-assets.mjs` (root `.miragon/brand-assets.yaml`),
  never edit. `assets/value-chain.css` loads tokens
  (layered), `diagram-js.css`, `cd-canvas.css`, then styles only on `--cd-ui-*` roles;
  `test/theme.sync.test.ts` guards both, `apps/vscode/test/tokens.sync.test.ts` pins the shell's
  sizes to the vendored `shell` tokens. In-canvas overlays stay at `z-index` 100 or below.
- `collaborative/` implements the `@miragon/modeler-api` 1.5 contract
  (`createCollaborativeModeler`/`createCollaborativeViewer`, `elements.bounds` included, and
  `contentBounds()`, `vcBounds.contentBounds(0)`: tight, `undefined` while empty, which the apps'
  `connectDiagramJs(…, { modeler, isEmpty })` fits to and the SVG export frames; it includes label
  text that runs past its shape, whose box `VcRenderer` measures on a 2D canvas each time it draws
  the shape, never on the live SVG, so the box holds at every zoom);
  `importDocument` validates first, erases the history silently (`clear(false)`), fits (unless
  `fitOnImport: false`, which both apps pass because the shell's viewport fits), keeps an open
  label edit across the import, and ends a running gesture first, as Escape does
  (`gesture/VcGestures`: `dragging.cancel(false)`; a pan, `hand.move`, whether the hand tool, Space
  held or Ctrl/Cmd and a press started it, is no gesture and keeps running, from the current view:
  the fitted one when the import fits, or one a host sets after it (the restore of L5) or while the
  pan runs (`canvas.viewbox.changed` re-anchors the pan's `localStart`; without it the next pointer
  move would put the old view back; not during the pan's own scroll, since diagram-js rounds the
  pan's `dx` to whole diagram units, and moving the start point there would add the rounding up,
  so a slow pan above 200 % would not move at all, told apart by the pan's drag context, not a
  flag; diagram-js's AutoScroll does not scroll under a pan, `gesture/PanAwareAutoScroll`, since
  the pan would keep its scrolls at the canvas edge and lose the diagram point under the pointer),
  and so does a palette tool that only waits for its next press, `lasso.selection`, `hand`,
  `spaceTool.selection` or `global-connect`, which stays armed; both bring back the selection they hold when they end, which `import.render.done` maps
  onto the imported elements by id (diagram-js's `Selection` refuses the removed ones); a connect
  that the connect tool starts from a removed shape is refused at `connect.init`, which also puts
  the tool down; a drop being applied is never cancelled, told apart by its drag context, not a
  flag; `clear()` treats all of them the same way;
  `test/browser/VcGestures.browser.test.ts`). `importText` and `clear()` called while
  a user action runs (from a host's change listener or any other listener inside it) wait until it
  has finished (`vcGestures.afterUserAction`, one queue in call order). A drop finishes at
  `drag.ended` or `drag.canceled` (#248; the queue flushes a microtask later, also when a throwing
  cleanup listener keeps diagram-js from firing either), so no listener of the drop, diagram-js's
  `SelectionBehavior` or the label editor a dragged append opens, meets a replaced diagram
  (`test/browser/VcGestures.browser.test.ts`). Any other action that runs a command, an
  undo or a redo (a click append, a keyboard create, a label commit at a press, a delete) runs from
  its first `commandStack.execute` or `commandStack.revert` until the handler that ran it has
  returned, a microtask later (#285): the selection and label editor of an append or a create open
  on the live element, and the import reopens the editor there; a handler that commits a label and
  starts a drag (a press on the canvas, a palette click without a press) still starts it, and the
  import then ends it as it ends any gesture, while a pointer press on the palette commits at its
  `mousedown` and its create survives; a command the host runs itself holds `clear()` and
  `importText` the same microtask. A drag's activation runs from its `drag.start` until its first
  `drag.move` (#336): diagram-js empties the selection in between and then reads the drag's
  context again, so an import from `elements.onSelection` that cancelled the drag there threw
  `Cannot read properties of null (reading 'cursor')`; held, it runs a microtask later, once
  `Dragging.move` has returned, and ends the drag (`drag.canceled`). A `destroy()` from any
  listener while the handler of the user's input goes on with the diagram (after a drag's init,
  start, drop, cancel or cleanup, or a command) tears the diagram down once that handler has
  returned (`vcGestures.tearDownAfterHandler`, #346, #380, #373), one from the selection listener
  that `elements.reveal` or an import's clear calls once that call has returned
  (`SelectionListeners.delivering()`, #415), and the selection the cancelled drag brings back reaches no host
  listener; no delivery calls a listener after `destroy()` or one an earlier listener of it
  unsubscribed (`test/browser/VcGestures.browser.test.ts`,
  `CollaborativeValueChain.browser.test.ts`). The
  direct `importDocument` cannot wait, it returns its warnings, and it first runs what still waits
  (`vcGestures.runHeldWork`), so the calls keep their order. The 1.5 surfaces: `interaction` is
  `vcGestures.isActive()` (set on the first `drag.move` of an activated drag that is no armed tool
  and no pan, cleared on `drag.ended`/`drag.canceled`, `GESTURE_CHANGED_EVENT`; the delivery skips
  a listener once the modeler is destroyed or the listener unsubscribed, and a `drag.move` whose
  listener ended the drag stops there; the viewer, which has no `vcGestures`, reports false;
  `CollaborativeValueChain.browser.test.ts`); `appearance` (`appearance/`)
  reports `VALUE_CHAIN_THEMES` (`["light"]`, the themes of `valueChainNotation`, which both apps,
  the e2e suites, the smoke test and the extension host's theme bridge read there) and writes
  `data-cd-theme="light"` and `data-cd-kontrast="hoch"` on `diagram.container`; the container sets
  `color` from `--cd-ui-text` and its high-contrast rules key on the nearest carrier, so the
  computed colours equal light on a dark page (`appearance.browser.test.ts`).
  `test/browser/support/pointer.ts` holds the pointer helpers (`CanvasPointer`, with a
  `startGesture` on Order to Cash and the kit's harness field `armTool`) and `exportImage`; the conformance harness fills
  `startGesture` and `startPan` (the hand tool) on the Porter example. A view change never
  commits a label edit: the text box follows the view (`canvas.viewbox.changed`), only Enter,
  blur, `element.mousedown` and `drag.init` commit. The factories take the contract's
  `freeArea`/`fitOnImport`/`undoRedoKeys`. New elements get random ids.
  `test/browser/conformance.browser.test.ts` runs the kit, where a skip or an advisory fails.
- `palette/`: `VcPaletteProvider` (the entries, keyboard creation in the `freeArea`, the entries
  `vcReadOnly` refuses: all but `ENTRIES_ACTIVE_WHILE_LOCKED`, Lasso and Hand, and the tool manager kept in step with the drag that arms each tool:
  diagram-js misses the cancel of a drag the pointer has not moved, keeps a tool shown after a press
  on a tool entry whose click arms nothing, and shows the hand and the space tool released during
  and after a pan or making space, #458, #462) and, for a host
  without the shell (designIQ, #252), `VcPaletteToolbar`, the kit's `PaletteToolbar` (`role="toolbar"`, the roving tab stop and
  its keys, `aria-pressed` from `tool-manager.update`, `aria-keyshortcuts`, `aria-disabled` on
  the locked entries under the lock, the palette ahead of the `<svg>`) and the kit's `PaletteTooltip` (diagram-js's `paletteTooltip`, its own `role="tooltip"` element
  8px below the palette with the timing, focus, press, Escape and touch rules of guide §5.6; right
  of the entry for a palette a chrome skins); `value-chain.css` lays out
  `.vc-container .djs-palette:not([data-chrome="palette"])` after guide §5.5 on the roles and the
  `--cd-shell-rand`/`-zeile`/`-ziel`/`-frei` measures, in the second row of §5.15 at a container
  (`value-chain`, inline size) of at most 760px. The toolbar does nothing where
  `modelerShell` is registered or a chrome marks the palette `data-chrome="palette"`, and
  `shellModule` replaces the tooltip, so the shell's palette stays the shell's
  (`test/browser/VcPaletteToolbar.browser.test.ts`, the apps' e2e for the shell's).
  The kit's `hoverTooltipTeardownModule`, which `vcPaletteModule` brings along, cancels a show of
  diagram-js's `hoverTooltip` on `diagram.destroy`. `PaletteTooltip` does not use that service, but a host that
  brings diagram-js's palette tooltip back does, and its tooltip would otherwise render into the
  destroyed canvas (#400, `test/browser/VcPaletteProvider.browser.test.ts`).
- `read-only/VcReadOnly`, the kit's `EditLock`, is the edit lock of an invalid file (`setReadOnly(true, { delayMs })` locks
  at once and shows the palette's marks after the delay, as the shell's does, guide §13.5);
  `diagram-menu/` holds the Export and
  Help entries and the shortcut groups (`diagramShortcuts`) both apps hand the shell, typed
  structurally (renderers never import the shell). Both apps open the dialog with
  `shell.showShortcutsDialog(diagramShortcuts(shell, …))`; the dialog and the PNG export are the
  shell's, and the renderer keeps no copy of either
  ([#257](https://github.com/Miragon/modeler-suite/issues/257)).
- Only `VcModeling` writes an element's properties, one method per intent (`updateLabel`, `setColor`,
  `setConnectionType`), on the kit's private `PropertyCommands`.
- Copy and paste (#286): `copy-paste/VcCopyPaste` replaces diagram-js's `copyPaste`, `VcRules`
  allows `element.copy` for steps, org units and relations (diagram-js keeps a relation only
  with both ends, and its cut removes only what it copied), `VcCopyPasteBehavior` carries
  `vcType`, `vcLabel`, `color` and `link` (no vendor extensions), and the element factory gives
  the copies fresh ids. A paste follows the pointer while it is on the canvas `<svg>` (a `create`
  gesture, so an import ends it); without it, and always for a duplicate, the copy lands
  `PASTE_OFFSET` (20) right and down from the original, the n-th paste after a copy n times as
  far, the first paste after a cut in place unless an original is back (undo, import), as one
  `elements.create` command, selected (a host's `destroy()` from its change listener tears the
  canvas down after that, and no host listener hears the selection; a direct `Modeler.destroy()`
  from a listener of the command leaves it out). Under
  `vcReadOnly` copy works and cut, paste and duplicate do nothing
  (`test/browser/VcCopyPaste.browser.test.ts`).
- `modeling/VcLayouter` + `CroppingConnectionDocking` crop connections at the chevron
  contour (via the renderer's `getShapePath`).
- Connection type during connect/create drags comes from `vcConnect.pendingType`
  (read by `VcRules`, reset on interaction cleanup).

## Architecture

The modeler meets every rule of the suite's [architecture rules](../../docs/architecture/rules.md)
with no exception: keep it that way. What it looks like:

- The schema model's data is read-only, and each finding of `documentIssues` carries a code of
  `DOCUMENT_ISSUE_CODES`. Value Chain has no DSL, so the schema model's `./notation` entry is the
  `NotationDescriptor` (`valueChainNotation`): names, the suffixes, the themes, the Porter example
  (`example/porter.vc.json` holds the same text, a test keeps them equal), `newModelText`, the
  merge, the findings with their ranges (`json-unreadable` for a text that is no JSON) and the
  outline. Hosts take what they know of the notation from there, never from the renderer. Its
  unit tests run the notation kit, every case.
- The operations package ([README](packages/operations/README.md)) edits a chain with operations and
  reads it, on the kit `@miragon/modeler-operations` and the schema model. Its engine, reading and
  copied tests came from designIQ, so a line of them changes only for a reason of
  [moved as measured](packages/operations/README.md#moved-as-measured). `src/reading` stands below
  `src/engine`; the `./reading` entry loads the kit alone, neither the schema model nor zod, and the
  findings, which need both, are the `./findings` entry's. Neither loads the engine. It takes
  nothing of the renderer, and neither the renderer nor an app imports it (S8), so
  `src/engine/layout.ts` is a port of `VcLayouter` and of the outlines it crops at. A change of how
  the canvas routes a connection needs the same change there. No test here notices: designIQ's
  browser test of the engine's outputs does, once it takes the changed renderer.
  `src/engine/place.ts` and `src/engine/sweep.ts` port the append rules (`VcAutoPlaceBehavior`), and
  no test in either repository compares them with the renderer's: change both sides together. Its
  Vitest project `operations` runs in plain Node with the kit and the schema model from source, and
  the kit's checks run on the engine in `test/engine.conformance.test.ts`.
- The renderer builds on `@miragon/modeler-diagram-js` (the edit lock, the palette toolbar and
  tooltip, the key scope, the property command, the shortcut chips). Its folders stand in layers,
  named in [`.dependency-cruiser.cjs`](.dependency-cruiser.cjs): types, theme, model, appearance,
  the diagram menu, gesture and read-only ← draw ← bounds, connect, copy-paste, keyboard, modeling,
  ordering, resize ← append, io, label editing, popup, rules ← context pad and palette ← viewer ←
  collaborative. A folder is used through its `index.ts`; a new folder needs its place in a layer.
  Only `VcModeling` writes an element's properties, with one method per intent.
- The web app is the shell's `startWebModeler` around a `DiagramCanvas`; the extension's
  diagnostics are the shell's `NotationDiagnostics`; the IDE editor sets Zod up itself.
- The e2e suite runs on the shell's test pages, its page objects and fixtures
  (`WebAppPage`, `VsCodeWebviewPage`, `OrcaPage`, `LabelEditor`, `CodeEditor`, `BrowserEngine`
  of `@miragon/modeler-shell/testing`) and `tooling/playwright.mjs`. What `e2e/tests/support`
  keeps is Value Chain's own: the web app's handle and its document, the diagram's label editor
  and shortcut groups for the kit, and the PNG pixel check. The web app's download names are the
  shell's (`fileBase` `value-chain`, the placeholder titles), the same as the app's own before it;
  `webapp-chrome.spec.ts` pins them.
- Every function has an owner (C11): what was a free function is a method of the class that does the work, only the entries stand free, and no class holds static members alone, private ones included (`encapsulation/no-static-only-class`). Worth knowing: the schema model's `serialize.ts` keeps its published functions and delegates to `new DocumentChecks(data)` (`validated()`, `issues()`), `new CanonicalJson(document).text()` and an `ExtensionFields` per document part; the example is `PorterExample` (its `text`, and `new PorterExample(documentText).withExampleInserted()`), the merge `new ValueChainTextMerge(lastSynced, external, draft).merged()`. In the renderer the draw folder shares `new ShapeFill(color).colors()` (with `ColourReadings`, which holds its own detached canvas), `ShapeGeometry` (`new ShapeGeometry(width, height)`) and the icons, built on `IconFrame` and the Lucide table; `VcRenderer` measures labels with its own `LabelBox`, and the palette and context pad providers write their entries' markup themselves; the contract's mount is an instance of `CollaborativeValueChain` (its `surface()` the object a host gets) with `SelectionListeners`, the appearance surface `Appearance.surface()`; `VcLayouter.isRowArrangement` and `hierarchyChildren` are the predicate routing and auto-placement share. The extension's commands are `new DiagramCommands(editors).register()`, its editor `new DiagramEditor(context).register()`; the web app reads a text with `new DiagramText(text).opens()`.
- Every test is named after its file (T1): `foo.test.ts` and `test/browser/foo.browser.test.ts` test `foo.ts`, one of each per file. A browser test that grew from several files keeps each former file as one `describe` block: `VcGestures.browser.test.ts` holds an import that cancels a gesture and one during a drop or a user action, `CollaborativeValueChain.browser.test.ts` the destroy and interaction cases, `Modeler.browser.test.ts` the integration and regression cases. Drift tests end in `.sync.test.ts` (the docs' format page, the extension's contributions and notices).

## Commands

- `npm run value-chain build`: schema-model and operations (tsup) + renderer (vite lib) ·
  `npm run value-chain build:webapp` · `npm run value-chain build:vscode` (esbuild, bundles
  packages from source)
- `npm run value-chain dev:webapp`: editor at http://localhost:5181 ·
  `npm run value-chain dev:vscode`: watch build
- `npm run value-chain test`: unit (node; `packages/*/test` and `apps/*/test`, with a `vscode`
  mock) and the operations package · `npm run value-chain test:browser`: Chromium (vitest browser
  mode; jsdom lacks `getBBox`, so renderer integration tests must be browser tests) · `npm run value-chain test:e2e`:
  Playwright in `e2e/`, project `webapp` (port `E2E_PORT`, default 5181) and `vscode-webview`
  (the webview inside the shell's VS Code stub, port `E2E_WEBVIEW_PORT`, default 5191), and
  `webapp-webkit` with the web app's Share and focus hand-back specs in WebKit
  (`npx playwright install chromium webkit` once) ·
  `npm run value-chain test:vscode`: the packaged extension in a real VS Code. It packs the VSIX
  (`vscode:prepublish`), unpacks it and runs `runVsCodeSmoke`
  (`@miragon/modeler-shell/testing/vscode-electron`) on `example/porter.vc.json`: chrome, the
  default palette edit, save checked by `parseDocumentJSON`, undo, VS Code's four default themes,
  screenshots in `test-results/vscode-smoke/`. Own Vitest config (`apps/vscode/test-smoke/`), never
  in `npm test`; no build needed; Linux needs `xvfb-run -a`; no retry (the shell's driver parses
  the save only once the tab is clean and the file holds still, and itself writes a theme switch VS
  Code missed again); `VSCODE_VERSION` picks the VS Code release, `VSCODE_SMOKE_VSIX` a prebuilt
  VSIX to test instead of packing one, `VSCODE_SMOKE_KEEP=1` keeps VS Code's logs; an agent running
  it on Linux under `xvfb-run -a` sees the timings with the flag given to the workspace, since the
  alias `npm run value-chain` passes no flag on:
  `npm run test:vscode -w @miragon/value-chain-modeler-workspace -- --reporter=default` ·
  `npm run value-chain test:vscode:docker`: the same test in a Linux container under
  `xvfb-run -a` (`modeler-shell-vscode-docker` of the shell; needs Docker, copies the suite without
  `node_modules`, runs `npm ci` there, caches VS Code in a Docker volume shared by every modeler),
  no VS Code window; prints the full log, no reporter flag (it rejects one); variables only via
  `npm run test:vscode:docker -w @miragon/value-chain-modeler-workspace -- --env NAME=value`, or
  `--env NAME` for the host's value, a variable set in front of `npm` does not reach the
  container. **From an agent, run this one, never `test:vscode` on macOS**: its VS Code window
  takes the user's focus (see [`CONTRIBUTING.md`](CONTRIBUTING.md#vs-code-smoke-test))
- `npm run value-chain build:orca`: the Orca plugin into `apps/orca/plugin/` (the editor definition
  the VS Code webview mounts too, `apps/ide-editor/src/editor.ts`, on `orcaEditorHost` with the merge of `valueChainNotation`, see
  the suite's [`CONTRIBUTING.md`](../../CONTRIBUTING.md#orca-plugins)) ·
  `npm run value-chain test:orca:docker`: the plugin in a real Orca in a Linux container
  (`modeler-shell-orca-docker`); the e2e project `orca-editor` runs it in the shell's Orca stub
- `npm run check:build -w modelers/value-chain/apps/webapp`: after `build:webapp`, checks the head
  markup and the licence comments the production bundle must carry
- `npm run value-chain lint`: Oxlint + typecheck · `npm run value-chain depcruise`: module-graph
  rules

Build packages before running unit tests (workspace deps resolve to `dist`). What CI runs, when the
VS Code smoke runs there, and how releases version and publish the packages (npm via trusted
publishing) and the extension (`miragon-gmbh.value-chain-modeler`, Marketplace, once the smoke test
passed on the VSIX it uploads) is in the suite's
[docs/ci-and-releases.md](../../docs/ci-and-releases.md).

## Conventions

- Pins follow the suite's rule; workspace cross-deps use the exact current workspace version
  (the release bumps them). The one exception:
  the runtime libs a host shares are ranged `peerDependencies` (`zod` in schema-model, operations
  and renderer, `diagram-js`/`didi`/`tiny-svg` in the renderer), so a host dedupes them; a second
  copy breaks `instanceof`, schema identity and the diagram-js injector. Each is mirrored by an
  exact devDependency, and the apps take them as exact dependencies. See
  `.claude/rules/package-json-fixed-versions.md`.
- Keep `schema-model` DOM-free (P1). JSON serialization must stay deterministic
  (sorted ids, sorted keys, 3-decimal rounding).
- Conventional Commits with the scope `value-chain` (`feat(value-chain): …`,
  `fix(value-chain): …`), as everywhere in the suite.
- For value-chain domain work (notation, `*.vc` / `*.vc.json`), use the skill in
  [`.claude/skills/value-chain-modeling/`](.claude/skills/value-chain-modeling/).
- Contributor notes for this modeler in [`CONTRIBUTING.md`](CONTRIBUTING.md).
- The VS Code webview mounts the IDE editor (`apps/ide-editor`) with `mountIdeEditor` of
  `@miragon/modeler-shell/ide` on `vsCodeEditorHost()`; the editor and the extension host
  (`diagramEditorOptions.ts`) both take their themes from `valueChainNotation.themes`. Undo
  belongs to the document (`undoRedoKeys: false`); an invalid file locks the canvas
  (`vcReadOnly` + `shell.setReadOnly`). `apps/vscode/THIRD_PARTY_NOTICES.md` is generated
  (`npm run notices -w modelers/value-chain/apps/vscode`) and checked by a unit test.
- The extension's document plumbing is the shell's too: `apps/vscode/src/diagramEditor.ts`
  registers the custom editor with `registerModelerEditor` of
  `@miragon/modeler-shell/vscode/extension` (sync, echo suppression, minimal line edits, undo
  through the document, "Insert example", the problems pill), handing it `withExampleInserted`,
  the findings of `valueChainNotation` through the shell's `NotationDiagnostics` (`diagnostics.ts`,
  each one an error with its code on the pill, dropped from the Problems view
  when the editor closes), the export and
  `presence: { cursors: true }` (designIQ's live presence with pointers, the shell's API.md), and registers the commands with it (fit and export from
  an editor title button go to that button's diagram, from the Command Palette to the focused
  one). The webview's half is `connectDocumentSync`, whose `exportText` writes the canonical JSON,
  or keeps the document's own text while the canvas shows the diagram it describes, so a formatted
  file keeps its formatting until the diagram changes. The options that need no `vscode` live in
  `apps/vscode/src/diagramEditorOptions.ts`, which the e2e page also registers against the shell's
  host stub (`?host`, `e2e/tests/vscode/document-sync.spec.ts`).
- Both apps export the PNG through `svgToPng` of `@miragon/modeler-shell/export` with
  `background: COLORS.surround` (guide §10.7, `#F9F7F7`) and `onFontFallback`. In the web app the
  shell's `startWebModeler` exports (`pictureBackground`) and its toasts are the shell's, worded
  with `documentNoun: "diagram"`: a warning ("Exported … in a system font. Geist couldn't be
  embedded.") instead of the success toast, and on a rejection "Couldn't export the diagram as
  PNG. Try again, or export it as SVG.", never `error.message`. The IDE editor hands
  `fontFallback: true` on with the export and the extension host shows the same sentence as a
  warning notification; its own `failure` sentences in `apps/ide-editor/src/editor.ts` say the
  same on a rejection.
  The web app lets the shell read the page's Geist faces; the webview cannot fetch its font files
  (no `connect-src`), so `apps/ide-editor/src/geist.ts` hands the shell all five Geist subsets as
  `data:` URLs, which the `?dataurl` esbuild plugin of `apps/ide-editor/esbuild.mjs` (and the Vite plugin
  of `e2e/webview/vite.config.ts`) inlines. The e2e suites read the corner pixel of the PNG.
- Both apps connect the shell with `connectDiagramJs(shell, diagram, { modeler, isEmpty })`: the
  shell fits to the contract instance's `contentBounds()`, `isEmpty` is the cheap
  `vcBounds.isEmpty()`. Every shell-conformance suite feeds the kit's `labelEditor` the shell's
  `LabelEditor` on diagram-js's direct editing (`e2e/tests/support/label-editor.ts`); the IDE suites
  declare `canvasMenuAction` absent, since their menu has no File or Model action.
- The web app is the shell's `startWebModeler` (`@miragon/modeler-shell/web`) around a
  `DiagramCanvas` (`apps/webapp/src/diagram-canvas.ts`) on the renderer's collaborative modeler:
  File/Export/Help menu, Share, legal line, toasts, start screen, the empty-file hint after "New
  diagram" (without "Insert example"), drop zone; no problems list, since a document that validates
  imports without warnings. `index.html` is static `data-cd-theme="light"`; the Vite plugin puts
  `webHeadMarkup` in place of `<!-- miragon-mode -->` and defines `__START_SCREEN__` from the
  listing. It keeps the canvas's undo keys, autosaves the canonical JSON in `localStorage`
  (`BrowserDocumentStore`; a kept text the canvas refuses gets the shell's error toast and stays
  in the store until the next document or edit) and writes a share link (`#mz=`, deflate-raw, `DiagramLinkCodec`, which reads a link
  whose text is no diagram as broken) only on Share; the address bar keeps it only while it holds the
  diagram on the canvas (`following: "until-change"`). A link that inflates past 5 MiB reads as
  broken. Replacing a diagram offers Undo instead of `confirm()`. Cmd/Ctrl+S saves the `.vc.json`.
  `window.__valueChainApp` (shell, modeler, connection, `destroy()`) is the e2e handle.
- Write comments only for constraints the code cannot express itself.
