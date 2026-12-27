# CLAUDE.md

Domain Storytelling for the Miragon modeler suite: the renderer is
[egon-core](https://github.com/Miragon/egon-core) (GPL-3.0-or-later, Miragon's standalone core of
egon.io, on diagram-js), consumed through `egon-core/collaborative` and `egon-core/style.css` (its `egon-core/icons`
starter set is pinned by `canonical-texts.sync.browser.test.ts`). The suite wraps it in `packages/renderer` and puts the shell around it. The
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
package the page bundles (egon-core's runtime dependencies among them), egon-core's own notices,
the align-to-origin code its dist carries and the licence of the bpmn icon font its stylesheet
inlines (`packages/renderer/licences/bpmn-font.txt`), both missing from egon-core's notices
([egon-core#458](https://github.com/Miragon/egon-core/issues/458)); `notices.sync.test.ts` keeps it fresh and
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
DOM libraries or egon-core, and never uses `window` / `document`. Oxlint and dependency-cruiser
enforce it. For egon-core both have a rule of this modeler: `domFreeRestrictedImports` in
`oxlint.config.ts` (the preset adds it to its own `no-restricted-imports` lists of the DOM-free
packages, since a list of the modeler's own would replace them) and `dom-free-no-egon-core` in
`.dependency-cruiser.cjs`. `test/modeler-boundaries.test.ts` at the root pins both.

## The `.egn` file (`packages/schema-model`)

egon-core writes and reads the text; the schema model only knows it well enough to work without a
canvas:

- `EGN_SUFFIX`, `EGN_VERSION` (`4.0.0`), `STARTER_ICON_SET` (Person and Document, as egon-core's
  `starterIcons` export writes them).
- `newModelText(title)` (`NewDomainStory`), `EMPTY_DOCUMENT` (`newModelText("")`, also what a
  blank file imports as) and `EXAMPLE_DOCUMENT` (`CinemaTicketExample.text`, "Buying a cinema
  ticket", `example/buying-a-cinema-ticket.egn`): the canonical bytes egon-core's `exportText()`
  writes for them, so a new file is not dirty once the editor has loaded it.
  `canonical-texts.sync.browser.test.ts` in the renderer pins that.
  `new CinemaTicketExample(text).withExampleInserted()` is "Insert example".
- `./notation` (`domainStorytellingNotation`): what a host without the canvas knows of the
  notation, the contract's `NotationDescriptor` but for `merge` and `outline` (id `domain-story`,
  the names, `.egn`, the themes `["light"]`, the example, `newModelText`, `withExampleInserted`,
  the findings). egon-core holds the merge (`mergeDomainStoryText` of `egon-core/collaborative`),
  which the schema model may not import, so the notation kit is not bound until egon-core offers
  a merge without diagram-js ([egon-core#461](https://github.com/Miragon/egon-core/issues/461)); the hosts read
  their themes, example and findings here, never from the renderer.
- `documentProblems(text)` for VS Code's Problems view, the web app's open check and the IDE
  editor's Insert example: what egon-core 0.6.1's import checks, in every shape egon.io wrote (EGN 4.0.0, legacy `{ domain, dst }`
  with levels as JSON text, the bare element list), with codes from the suite's vocabulary
  (`DOCUMENT_PROBLEM_CODES`, each described in
  [the schema model's README](packages/schema-model/README.md#finding-codes)), the two depth
  bounds included: a value more than 1,000 levels deep
  (`value-nesting-outside-limits`, a level written as JSON text counted from level 2; a legacy
  text at the bound opens, but egon-core's EGN 4 export of it does not,
  [egon-core#457](https://github.com/Miragon/egon-core/issues/457)) and groups
  nested more than 1,000 deep by egon-core's own nesting rules (`group-nesting-outside-limits`,
  `src/problems/nesting.ts`). A shape's `x` or `y` past a 32-bit float is
  `position-outside-limits`: egon-core's validator takes it, but drawing it throws in SVG's
  `setTranslate`, so the import fails
  ([egon-core#459](https://github.com/Miragon/egon-core/issues/459)). A text whose later
  duplicate key shadows a value nested too deep for jsonc-parser's tree is checked all the same,
  its findings on the first line. Every finding but `version-unknown` (a warning) means the import
  refuses the text. Its sources are `src/problems.ts` and `src/problems/`. When egon-core's
  validator changes, change it with it: `problems.sync.browser.test.ts` in the renderer imports
  `REFUSED_TEXTS` (one text per refusal reason) and `TAKEN_EDGE_TEXTS` through the real import and
  fails on any text the two judge differently.

## Renderer architecture (`packages/renderer`)

The suite writes no notation code: `src/collaborative/client.ts` wraps egon-core's
`createCollaborativeModeler` for the contract and the shell.

- `createCollaborativeModeler(options?)` takes the contract's options plus `additionalModules`
  (instantiated in every editor session egon-core builds). It attaches egon-core at once to its
  own container (`div.domain-storytelling`, `CONTAINER_CLASS`), so `diagram.get` works before a
  host places it; a host calls `attachTo(host)` once or moves `diagram.container` itself.
- `diagram.get(name)` reaches the **live** session's injector, read anew per call
  (`live-session.ts`): egon-core builds other sessions for an import's rehearsal and for exports.
  A host's `canvas` and `zoomScroll` come as proxies (`host-view.ts`) whose view changes run
  through egon-core's `domainStoryInteractions.keepOpenThrough`, so the shell's zoom and fit keep
  an open label editor open; the user's own wheel and pan still commit it.
- `importText` maps a blank text to `EMPTY_DOCUMENT` and fires diagram-js's
  `import.render.start` and `import.done` on the live session (egon-core fires none, and
  `connectDiagramJs` syncs the empty hint and the viewport on them). Since egon-core 0.6.0 an
  import after a copy shows only the new story (egon-core#394), but starts with an empty
  clipboard, which egon-core 0.6 scopes to one story: copy, undo in VS Code (an import), paste
  pastes nothing. egon-core fixes that on its side ([egon-core#469](https://github.com/Miragon/egon-core/issues/469), [egon-core#470](https://github.com/Miragon/egon-core/pull/470): one clipboard per client,
  and a paste that would lose artwork is refused); the bump to the release that carries it
  replaces the test "starts the imported story with an empty clipboard". The wrapper's former
  workaround for #394 is gone, its test stays.
- egon-core's version banner (`domainStoryVersionBanner`) is replaced by a no-op: the chrome is the
  shell's.
- Read-only lock: `diagram.get<StoryReadOnly>("domainStoryReadOnly").setReadOnly(boolean)`
  (`src/read-only/`) is the kit's `EditLock`: it blocks every rule that changes the story, the
  context pad, the label editor and paste, and adds the activity popup, the creating palette
  entries and every editor action but selection, lasso, hand, copy and zoom; it fires
  `READ_ONLY_CHANGED_EVENT` (an `EditLockChange`). egon-core builds a session anew for an import's
  rehearsal, an export and an import it cannot apply in place, so the lock reads the client's
  shared state (`StoryClientState.readOnly`), and a lock built while it holds starts locked: it
  holds through every import.
- Keyboard creation (`src/palette/StoryKeyboardCreate.ts`): a creating palette entry clicked with
  `detail === 0` creates its shape at the free area's centre, selects it, focuses the canvas and
  opens the label editor, as one undo step. `StoryPaletteTools.ts` adds the hand tool and the
  titles and keys of lasso, hand and space.
- `createCollaborativeViewer` is the modeler locked for good, with `meta.editable === false` and no
  palette or context pad (`VIEWER_CLASS`). `appearance` (the kit's `appearanceSurface`) offers the notation's themes (`["light"]`), so the
  contract kit's appearance and viewer cases run.
- `diagramMenu` and `diagramShortcuts` (`src/diagram-menu/`) are structural mirrors of the shell's
  types; the renderer never imports the shell.
- The CSS entry is `@miragon/domain-storytelling-renderer/style.css`
  (`src/style/domain-storytelling.css`): the vendored tokens, egon-core's `style.css`, and the
  mapping of diagram-js's colours onto the `--cd-ui-*` roles. The apps alias that subpath before
  the package itself (esbuild would otherwise append it to the index alias).

The wrapper's additions above belong in egon-core, each with an issue there: import events
([egon-core#462](https://github.com/Miragon/egon-core/issues/462)), host view changes that keep an open interaction open ([egon-core#463](https://github.com/Miragon/egon-core/issues/463)), the activity popup
under the lock ([egon-core#464](https://github.com/Miragon/egon-core/issues/464)), a read-only lock and the viewer ([egon-core#460](https://github.com/Miragon/egon-core/issues/460)), keyboard creation
([egon-core#467](https://github.com/Miragon/egon-core/issues/467)), the live editor session for extension modules ([egon-core#468](https://github.com/Miragon/egon-core/issues/468)), and, for the schema model,
the merge ([egon-core#461](https://github.com/Miragon/egon-core/issues/461)), the new story's text ([egon-core#465](https://github.com/Miragon/egon-core/issues/465)) and the import's checks as data ([egon-core#466](https://github.com/Miragon/egon-core/issues/466))
from an entry without diagram-js. Drop each workaround once a release brings it, keeping the test
that shows it. The no-op version banner
stays: the chrome is the shell's. No module of the
wrapper stops an event egon-core relies on: egon-core 0.6 ignores such a stop and reports it
through `reportError` (its ADR ARC-10), which the browser tests' `mounts` record and most suites
fail on. egon-core names an icon's class `egon-icon-<name>` and a built-in glyph's
`icon-domain-story-<glyph>`; the stylesheet colours both, and `palette-icons.sync.browser.test.ts`
pins the names.

## Architecture

The modeler follows the suite's [architecture rules](../../docs/architecture/rules.md). What it
looks like:

- Every function has an owner (C11): the schema model's checks are `StoryChecks` and
  `ElementChecks` on `JsonChecks`, with `FindingText` and `Place` for the spots; the renderer's
  mount is a `StoryMount` (`client.ts`), the host view `HostServices` and `ImportEvents`.
- The renderer builds on `@miragon/modeler-diagram-js` (the edit lock, the appearance surface,
  the shortcut chips, the keyboard click). Its folders stand in layers, named in
  [`.dependency-cruiser.cjs`](.dependency-cruiser.cjs): model and theme ← read-only, palette and
  the diagram menu ← collaborative.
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

egon-core is pinned by the URL of its release archive (0.6.1) in `packages/renderer`, the one
workspace that imports it; see [the rule](.claude/rules/package-json-fixed-versions.md). It brings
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
  `documentProblems`), the renderer's menu and the token drift `theme.sync.test.ts` (no colour
  literal, roles only, the vendored tokens' checksums), and the apps' unit tests; in
  `apps/vscode/test/` the drift tests `tokens.sync.test.ts` (the vendored tokens against the shell's sizes) and
  `menu.sync.test.ts` (the renderer's menu against the shell's types), and `notices.sync.test.ts`
  (`THIRD_PARTY_NOTICES.md` is not stale), as `apps/webapp/test/notices.sync.test.ts` for the
  web app's.
- `npm run domain-storytelling test:browser`: Chromium. `conformance.browser.test.ts` runs the
  contract's kit with no skip and no pinned exception (`onSkip` and `onAdvisory` throw), the
  appearance and viewer cases included. The other suites cover the canonical texts, merge,
  `documentProblems` against the real import, keyboard creation, the read-only lock, the live
  `diagram`, the host view and import events, the import after a copy (egon-core#394), the
  group membership of egon-core#395 and the merge of egon-core#396, the palette's icon classes,
  and that egon-core reports nothing through `reportError` from import to destroy.
- `npm run domain-storytelling test:e2e`: Playwright in `e2e/`, projects `webapp` (port
  `E2E_PORT`, default 5185) and `vscode-webview` (`E2E_WEBVIEW_PORT`, default 5195): the shell's
  kit on both hosts (`csp` on the shipped production bundle), the document both ways in VS Code
  (`document-sync.spec.ts`) and the webview's exports (`vscode/webview.spec.ts`), and in the web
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
