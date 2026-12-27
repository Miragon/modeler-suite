# CLAUDE.md

TypeScript library for viewing and editing __DISPLAY_NAME__ diagrams, built on
[diagram-js](https://github.com/bpmn-io/diagram-js) (MIT): a web app, a VS Code extension and an
Orca plugin on one renderer. The plain-text `.__EXT__` file is the source of truth.

## Monorepo (npm workspaces)

| Package                              | Purpose                                                                                | DOM |
| ------------------------------------ | -------------------------------------------------------------------------------------- | --- |
| `@miragon/__NOTATION__-schema-model` | data model, zod validation, the empty document                                         | no  |
| `@miragon/__NOTATION__-dsl`          | `.__EXT__` text ↔ model (lossless round trip); `./notation`: the notation's descriptor | no  |
| `@miragon/__NOTATION__-renderer`     | diagram-js viewer and modeler, the contract factories                                  | yes |
| `apps/ide-editor`                    | the editor both IDE apps mount (`mountIdeEditor`)                                      | yes |
| `apps/webapp`                        | web app on `@miragon/modeler-shell` (`web` host)                                       | yes |
| `apps/vscode`                        | VS Code custom editor (`ide` host)                                                     | yes |
| `apps/orca`                          | Orca custom editor (`ide` host), built into `plugin/`                                  | yes |
| `e2e`                                | Playwright, every host                                                                 | yes |

**P1, the DOM boundary:** `schema-model` and `dsl` never import `diagram-js`, `tiny-svg`, `min-dom`
or use `window`/`document`, and take only types from `@miragon/modeler-api`, but for the DSL's notation entry (`packages/dsl/src/notation/`), which builds the descriptor on the contract's merge functions and `ModelOutline`. No package under
`packages/` imports `@miragon/modeler-shell`; only the apps and `e2e` mount it. Enforced twice:
Oxlint (`npm run lint`) and dependency-cruiser (`npm run depcruise`).

## Architecture

The rules are the Miragon modeler suite's [architecture rules](https://github.com/Miragon/modeler-suite/blob/main/docs/architecture/rules.md); `npm run depcruise` holds the folder rules.

- **The notation's descriptor** (`@miragon/__NOTATION__-dsl/notation`, [`packages/dsl/src/notation/`](packages/dsl/src/notation/index.ts)): the example, `newModelText`, the merge, the findings with codes (`node-unreadable`, `statement-unknown`, `diagram-unreadable`), the outline and the themes. The renderer, the web app, the extension's diagnostics (the shell's `NotationDiagnostics`), the Orca editor's merge and the e2e test pages read it; no app keeps a copy of the example. Its unit tests run `registerNotationConformance` and `registerMergeConformance`. A finding code is API: renaming a released one is a breaking change.
- **The schema model** holds read-only data (`readonly` fields and arrays); the importer, the exporter, the merge and the DSL build new data and never change it.
- **The renderer** builds on `@miragon/modeler-diagram-js`: `ReadOnly` extends its `EditLock`, `DomainModeling` keeps its `PropertyCommands` private and offers one method per intent, the palette takes its hover tooltip teardown, the shortcut chips its `ShortcutKeys`, the contract adapter its `SelectionListeners`, `ViewboxState`, `appearanceSurface` and `destroyedError`. Its folders stand in layers, inner first, each reached through its `index.ts` ([`.dependency-cruiser.cjs`](.dependency-cruiser.cjs)): `model` and `theme`, `draw`, `io`, `gestures`, `modeling`, `read-only` and `rules`, `label-editing`, `keyboard`, `menu` and `palette`, `viewer`, and `collaborative`, which only `src/index.ts` reaches. The root of `src` holds only `index.ts`. A new folder joins a layer; one that needs an outer layer moves. `./menu` is an entry without diagram-js for the menu and the shortcut rows.
- **The apps** are thin: the web app is the shell's `startWebModeler` around a `DiagramCanvas` ([`apps/webapp/src/`](apps/webapp/src/main.ts)), both IDE apps mount the one `IdeEditorDefinition` of `apps/ide-editor`, and the extension's diagnostics are the shell's `NotationDiagnostics`.
- **e2e** drives every host through the page objects and test pages of `@miragon/modeler-shell/testing` (`WebAppPage`, `VsCodeWebviewPage`, `OrcaPage`, `VsCodeWebviewTestPage`, `OrcaEditorTestPage`, `LabelEditor`, `ShortcutsDialog`, `ShippedWebview`, `ShippedOrcaEditor`) and reaches the apps by name (`./webview`, `./editor-options`, `./editor`); what is left in `e2e/` is the notation's own.

## Commands

Node `^22.22.2 || >=24.15.0` (`engines`; CI runs the floor, Node 22.22.2), npm.

- `npm run build` (packages) · `npm run build:webapp` (then `npm run check:build -w apps/webapp`) ·
  `npm run build:vscode` · `npm run build:orca` (writes `apps/orca/plugin/`, the folder Orca loads)
- `npm test` · `npm run test:browser` (the `@miragon/modeler-api` conformance kit) ·
  `npm run test:e2e` (the `@miragon/modeler-shell` conformance kit on the `web` host and on the
  `ide` host in the VS Code webview and the Orca editor; ports `E2E_PORT`, `E2E_WEBVIEW_PORT`)
- `npm run test:vscode:docker`: the extension in a real VS Code inside a Linux container (needs
  Docker; it builds first, and no window opens on the host). `VSCODE_VERSION` picks the VS Code
  (default the newest stable release; `1.96.0` is the `engines.vscode` floor).
  `npm run test:vscode-smoke` is the same without Docker and without the build, for CI under
  `xvfb-run -a`; on a desktop its VS Code window takes the focus.
- `npm run test:orca:docker`: the plugin in a real Orca inside a Linux container.
  `npm run test:orca` needs the extracted Orca in `ORCA_APP` and a display (CI: `xvfb-run -a`);
  never run it on a Mac, where Orca's window takes the focus.
- `npm run lint` (Oxlint + every tsconfig) · `npm run format` · `npm run depcruise`
- `npm run dev:webapp` (also `npm run dev`): the web app through Portless at a named `.localhost`
  URL; Portless needs Node 24.15.0 or later. `npm run dev:webapp:plain` serves plain Vite on
  `127.0.0.1:5180` (`PORT` overrides it) on Node 22 as well. `npm run dev:vscode` watches the
  extension's bundles.

Build the packages before the tests: workspace dependencies resolve to `dist`.

## Conventions

- Conventional Commits (`feat`, `fix`, `refactor`, `chore`, `docs`, …), signed; the PR title is the
  squash commit release-please reads.
- Every new `@deprecated` gets an issue that names its target version as a number, filed by the
  pull request that adds it ([`CONTRIBUTING.md`](CONTRIBUTING.md#commits-and-releases)).
- Exact pins everywhere, internal `@miragon/__NOTATION__-*` deps and `@miragon/modeler-api`, `@miragon/modeler-shell` and `@miragon/modeler-diagram-js` included; the only ranges are the
  consumer-shared peers (`zod`, `diagram-js`, `didi`, `tiny-svg`), each mirrored by an exact
  devDependency. See [`.claude/rules/package-json-fixed-versions.md`](.claude/rules/package-json-fixed-versions.md).
- The text round trip stays lossless: unknown lines survive (`passthrough`), the serializer is a
  fixpoint of its parser, element ids are written into the text.
- The renderer implements `@miragon/modeler-api` (`createCollaborativeModeler`,
  `createCollaborativeViewer`, notation `__NOTATION__`); every harness hook of the conformance
  kit is filled, so a skip or an advisory fails `npm run test:browser`.
- An accepted import first ends a running gesture the way Escape does
  ([`gestures/`](packages/renderer/src/gestures/)); an armed palette tool and a hand-tool pan run
  on, and the contract's `importText` waits until a user's action being applied (a drop, the
  start of a drag, a keyboard create, a label commit, a key's command, an undo or a redo) has
  finished; a `destroy()` from any listener, also while a drag starts, drops or is cancelled or a
  command runs, tears the diagram down once the handler of that input has returned, or the
  host's call that reached the listener (`elements.reveal`, an import's clear), and no
  delivery calls a listener after `destroy()` or one an earlier listener of it unsubscribed. The
  descriptor's `themes` ([`themes.ts`](packages/dsl/src/notation/themes.ts), the renderer's
  `THEMES`) is the one list of themes: the contract's `appearance`, the shell in both apps and the
  theme bridge read it.
- CI: `ci-ok` is the merge gate, so a new job in `ci.yml` goes into its `needs`. `ci-ok` and the
  PR title check `validate-pr-title` are the checks for the `main` ruleset to require, not the
  single jobs. The VS Code smoke test runs in every CI run, every week, and before each publish of
  the VSIX.
  See [`CONTRIBUTING.md`](CONTRIBUTING.md#ci-and-the-merge-gate).
- Comments only where they explain why.

## Design system (mandatory)

All UI follows the Miragon product design system, the `miragon-brand:modeler-tool-design` skill
(`/plugin marketplace add Miragon/corporate-identity`, `/plugin install miragon-brand@miragon`).
`cd-tokens.generated.css`, `cd-tokens.generated.json` and `cd-canvas.css` are vendored unchanged
into `packages/renderer/src/theme/`; re-copy them with the `miragon-brand` plugin's
`scripts/brand-assets.mjs`, which reads `.miragon/brand-assets.yaml` and writes the checksums CI
checks (`.miragon/brand-assets.sha256`), and never edit them. The chrome is
`@miragon/modeler-shell` in both apps; the renderer's stylesheet reads only `--cd-ui-*` roles.

[`.miragon/brand.json`](.miragon/brand.json) turns on the plugin's brand-lint hook (`miragon-brand`
1.7.0 or later): after every file Claude writes or edits, it reports each hard finding back to
Claude, which fixes it before going on. The modeler is English, so A1, A3, A4, A7 and A11 are off
(guide §2); C5, A2 (no em dash as a connector), the anti-slop rules and the colour rules stay on.
CHANGELOGs, the third-party notices, tests, the e2e suite, snapshots and fixtures are ignored. An
intended notation colour sits between `// brand-lint-disable` and `// brand-lint-enable` (one line:
`// brand-lint-disable-next-line`), under a comment that says why. brand-lint reads no JSON and
only the colours of a `.ts` file, so strings there stay a review point. The hook takes the nearest
`.miragon/brand.json` and never merges two, so add none below the root. By hand, from the root (its
own walk of `.` skips every dot folder and dot file, which the hook still checks):

```sh
node <miragon-brand plugin>/scripts/brand-lint.mjs $(git ls-files -co --exclude-standard)
```
