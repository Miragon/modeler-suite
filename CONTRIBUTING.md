# Contributing

This guide covers what holds for the whole suite; each modeler's `CONTRIBUTING.md` adds what is
special to it ([Wardley Maps](modelers/wardley-maps/CONTRIBUTING.md),
[Event Storming](modelers/event-storming/CONTRIBUTING.md),
[Team Topologies](modelers/team-topologies/CONTRIBUTING.md),
[Context Maps](modelers/context-maps/CONTRIBUTING.md),
[Value Chain](modelers/value-chain/CONTRIBUTING.md), [C4 model](modelers/c4/CONTRIBUTING.md),
[Business Model Canvas](modelers/business-model-canvas/CONTRIBUTING.md),
[the board](modelers/board/CONTRIBUTING.md), which is a preview, in progress,
[Domain Storytelling](modelers/domain-storytelling/CONTRIBUTING.md), which is in progress and
GPL-3.0-or-later).
CI, releases and publishing are in [docs/ci-and-releases.md](docs/ci-and-releases.md), the rules
for agents in [AGENTS.md](AGENTS.md).

## External contributions

We're currently not accepting pull requests from outside the team: we can't review external
changes thoroughly enough to vouch for their quality and security, so such pull requests will be
closed. If you've found a bug or have an idea, please
[open an issue](https://github.com/Miragon/modeler-suite/issues/new). We read every one.

## Repository layout

One npm workspace (TypeScript ESM), one lockfile, one pre-commit hook. Every package and extension
keeps its own version, npm name and extension id.

```text
packages/
  api/                   @miragon/modeler-api: the collaborative-modeler contract and its conformance kit
  shell/                 @miragon/modeler-shell: the shared chrome, its conformance kit, the VS Code smoke driver
  operations/            @miragon/modeler-operations: the kit every operations package builds on, from designIQ
modelers/<modeler>/      wardley-maps, event-storming, team-topologies, context-maps, value-chain, c4,
                         business-model-canvas, board (a preview, in progress),
                         domain-storytelling (in progress, GPL-3.0-or-later)
  packages/              the npm libraries: schema-model, dsl / cml / layout / transforms, renderer;
                         in Team Topologies, Context Maps, Value Chain and the board also
                         operations, the engine and reading from designIQ;
                         in the board also files and host, which stay private
  apps/webapp            the web app
  apps/vscode            the VS Code extension
  e2e/                   Playwright suites for both apps
  example/, docs/        example files and the modeler's docs
extensions/
  modeler-collection/    the VS Code extension pack of every published modeler
plugins/modeler-kit/     the Claude Code plugin with the new-modeler skill and its template
.claude-plugin/          the suite's Claude Code marketplace
tooling/                 the Oxlint and dependency-cruiser presets every modeler uses
test/                    repository-level checks (plugin drift, boundaries, release config, CI paths)
docs/                    the documentation site, https://miragon.github.io/modeler-suite/
```

The `schema-model`, `dsl`, `cml`, `layout`, `transforms` and `operations` packages are DOM-free; the renderer
implements `@miragon/modeler-api` on diagram-js with what the renderers share from
`@miragon/modeler-diagram-js`, and both apps mount `@miragon/modeler-shell`. The
board differs: its canvas is React Flow, its DOM-free packages are `schema-model`, `files` and
`operations`, its
`docs/` holds the parts of its guide and no demo or screenshots yet, and its `apps/editors` bundles
the seven other renderers, whose models a board shows in place. Domain Storytelling differs too:
it draws with [egon-core](https://github.com/Miragon/egon-core) (GPL-3.0-or-later), which its
`renderer` package wraps for the contract and the shell, so the folder is GPL-3.0-or-later, every
workspace in it is `private`, the board does not carry it, and it has no `docs/` yet while it is
held back.

## Setup

Node `^22.22.2` or `>=24.15.0` and npm. From the repository root:

```sh
npm ci                                   # every workspace, and the pre-commit hook
npm run build:shared                     # @miragon/modeler-api, -shell and -operations
npx playwright install chromium webkit   # once, for the browser and e2e tests
```

The modelers read the shared packages from `dist`, so run `npm run build:shared` again after
changing them. Wardley Maps, Event Storming, Value Chain and C4 also resolve their own packages from
`dist` in their unit tests: run `npm run <modeler> build` before `npm run <modeler> test`. Team
Topologies, Context Maps, Business Model Canvas, Domain Storytelling and the board read their
packages from source.

## Scripts

Everything runs from the root. `npm run <modeler> <script>` runs a script of one modeler
(`wardley-maps`, `event-storming`, `team-topologies`, `context-maps`, `value-chain`, `c4`,
`business-model-canvas`, `board`, `domain-storytelling`), `npm run modelers <script>` runs it in
all nine.

| Root script                                 | Does                                                                          |
| ------------------------------------------- | ----------------------------------------------------------------------------- |
| `npm run build`                             | the shared packages, then every modeler's packages and apps                   |
| `npm test`                                  | the shared packages' tests, the repository checks, every modeler's unit tests |
| `npm run lint` / `npm run typecheck`        | Oxlint and type checks / type checks only                                     |
| `npm run format` / `npm run format:check`   | Prettier over the whole repository                                            |
| `npm run depcruise`                         | the module-graph rules of the shared packages and every modeler               |
| `npm run knip`                              | files, dependencies and exports nobody uses (`knip.ts`), part of `lint`       |
| `npm run publint`                           | the published shape of the shared packages                                    |
| `npm run test:plugin`                       | the checks in `test/`                                                         |
| `npm run test:browser` / `npm run test:e2e` | every browser test / e2e suite                                                |
| `npm run package:vscode`                    | every VS Code extension as a VSIX                                             |

| Modeler script                                   | Does                                                                                                 |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `build`                                          | its publishable packages                                                                             |
| `build:webapp`, `build:vscode`, `package:vscode` | the web app, the extension's bundles, the VSIX                                                       |
| `typecheck`, `lint`                              | type check; Oxlint and type check                                                                    |
| `test`                                           | Vitest unit tests                                                                                    |
| `test:browser`                                   | Vitest in Chromium, with the `@miragon/modeler-api` conformance kit                                  |
| `test:e2e`                                       | Playwright: web app and VS Code webview, with the shell's conformance kit (the board: its own specs) |
| `test:vscode:docker`                             | the packed extension in a real VS Code, in Docker                                                    |
| `depcruise`                                      | the module-graph rules, the DOM boundary among them                                                  |
| `dev:webapp`, `dev:webapp:plain`, `dev:vscode`   | the web app's dev server, the extension's watch build                                                |

A flag after an alias never reaches the script (npm takes it for its own option). Give it to the
workspace instead, after `--`:

```sh
npm run test:e2e -w modelers/wardley-maps/e2e -- --project=vscode-webview --grep "Share"
npm run test:vscode:docker -w @miragon/wardley-maps-modeler-workspace -- --env VSCODE_SMOKE_KEEP=1
```

## Dev servers

`npm run <modeler> dev:webapp` serves the web app through [Portless](https://portless.sh) at a
named `.localhost` URL (Node 24 or later); in a linked worktree the branch becomes a subdomain, so
parallel checkouts never collide. `dev:webapp:plain` is plain Vite on `127.0.0.1` (`PORT` overrides
the port).

| Modeler               | `dev:webapp`                                          | `dev:webapp:plain`      |
| --------------------- | ----------------------------------------------------- | ----------------------- |
| Wardley Maps          | `https://<branch>.wardley.localhost`                  | `http://127.0.0.1:5180` |
| Event Storming        | `https://<branch>.event-storming.localhost`           | `http://127.0.0.1:5180` |
| Team Topologies       | `https://<branch>.team-topologies-modeler.localhost`  | `http://127.0.0.1:5181` |
| Context Maps          | `http://<branch>.context-maps-modeler.localhost:8080` | `http://127.0.0.1:5181` |
| Value Chain           | plain Vite: `http://localhost:5181`                   | (no Portless)           |
| C4 model              | `https://<branch>.c4.localhost`                       | `http://127.0.0.1:5182` |
| Business Model Canvas | plain Vite: `http://localhost:5183`                   | (no Portless)           |
| Modeler Board         | plain Vite: `http://localhost:5184`                   | (no Portless)           |
| Domain Storytelling   | plain Vite: `http://localhost:5185`                   | (no Portless)           |

The HTTPS URLs need Portless's proxy, installed once per machine (asks for `sudo`):
`npx portless trust` and `npx portless service install`. `npm run <modeler> dev:vscode`
watch-builds the extension; debug it with the launch configuration in the modeler's
`.vscode/launch.json`.

## Tests

- **Unit:** `npm test`, or `npm run <modeler> test`.
- **Browser:** `npm run <modeler> test:browser` runs the renderer's integration tests and the
  contract's conformance kit in Chromium; a skipped case or an advisory fails the run. The board
  binds the kit with seven pinned skips, a deviation with an end that
  [its guide](modelers/board/AGENTS.md#tests) records.
  `npm run test:browser:shared` runs the shell's browser tests in Chromium and WebKit.
- **e2e:** `npm run <modeler> test:e2e` runs Playwright against the web app and the VS Code
  webview, both held to the shell's conformance kit; some modelers add WebKit projects. The board
  runs its own specs in the kit's place, a deviation with an end that
  [its guide](modelers/board/docs/ide-editor.md#three-deviations-under-the-shell-each-with-an-end) records.
  A running server is reused, so pick free ports beside another checkout:
  `E2E_PORT=6101 E2E_WEBVIEW_PORT=6111 npm run wardley-maps test:e2e`.

### VS Code smoke test

`test:vscode` packs the extension as the release does and runs it in a real VS Code: open a
fixture, check the chrome, edit, save, undo, switch the four default themes, with screenshots in
the modeler's `test-results/vscode-smoke/`. The board's smoke expects its one light picture under
each of the four themes and runs without the steps keys, history and workbench, a deviation with
an end that
[its guide](modelers/board/docs/ide-editor.md#three-deviations-under-the-shell-each-with-an-end) records.
On macOS it opens a window that takes the focus, so **run it in Docker locally**:

```sh
npm run wardley-maps test:vscode:docker
npm run test:vscode:docker -w @miragon/wardley-maps-modeler-workspace -- --env VSCODE_VERSION=1.96.0
```

`VSCODE_SMOKE_KEEP=1` keeps VS Code's logs, `VSCODE_SMOKE_SKIP=keys,history,workbench` skips
steps, `VSCODE_SMOKE_VSIX=<file>` smokes a packed VSIX. On a fresh checkout, where `npm ci` ran
before `npm run build:shared`, link the command once with `npm rebuild @miragon/modeler-shell`.
The driver and the container are documented in the shell's README,
[In Docker, without a window](packages/shell/README.md#in-docker-without-a-window).

### Orca plugins

Every modeler but C4, the board and Domain Storytelling is also an [Orca](https://orca.dev) custom editor in
`apps/orca`: the editor the VS Code webview mounts too (`apps/ide-editor`), on the shell's
`orcaEditorHost` with the notation's merge (`wardleyNotation.merge`, `eventStormingNotation.merge`, …), which Orca calls
for an agent's write under unsaved edits. Orca keeps the file, its dirty state, saving and
read-only tabs; the editor owns undo. Build one and load it into your Orca:

```sh
npm run wardley-maps build:orca          # writes apps/orca/plugin/
cd modelers/wardley-maps/apps/orca/plugin
orca plugin validate . && orca plugin check .
orca plugin dev load . --json            # prints the --approve fingerprint
orca plugin dev load . --json --approve <fingerprint>
```

`plugin/` is the folder Orca loads and the release publishes to
[Miragon/orca-plugins](https://github.com/Miragon/orca-plugins). The bundle is not minified and
ships no sourcemap, so the plugin stays within the size review of Orca's community directory
([#563](https://github.com/Miragon/modeler-suite/issues/563));
[#564](https://github.com/Miragon/modeler-suite/issues/564) brings the sourcemap back. Of zod's
error messages it keeps only the English ones
([#568](https://github.com/Miragon/modeler-suite/issues/568)). The editor needs Orca 1.4.252 or
later (`"frame": "isolated"`, the desktop app). Team Topologies' plugin is released in lockstep
with the modeler's other packages.

`images/` holds the cover and the screenshots of Orca's plugin directory
([#572](https://github.com/Miragon/modeler-suite/issues/572)), named in `orca-plugin.json`. They
come from the `product-shots` skill, see [Store images](#store-images). Orca shows no README, so
`apps/orca/README.md` is the page for people who install the plugin from GitHub.

The e2e project `orca-editor` runs the editor inside the shell's Orca stub: the shell's
conformance kit on the `ide` host (`ideHost: "orca"`, the `csp` case on the built plugin under
Orca's frame policy) and the document sync with an agent's writes. `test:orca:docker` runs the
plugin in a real Orca in a Linux container (never on the Mac itself, where Orca's window would
take the focus): Orca's validate and check, the load with its approval, the editor in both themes
and Orca's logs. Edits, saves and undo are the stub's, since in a real Orca only
`orca plugin shot --act` types into an editor and a shot may lose the editor it acts on; so are an
agent's writes, since every shot loads the editor afresh from the file.

```sh
npm run test:e2e -w modelers/wardley-maps/e2e -- --project=orca-editor
npm run wardley-maps test:orca:docker
```

## Store images

The covers and screenshots of the VS Code Marketplace pages (`modelers/<modeler>/docs/screenshots/vscode/`,
linked from each `apps/vscode/README.md`) and of Orca's plugin directory (`apps/orca/images/`) come
from the `product-shots` skill of the `miragon-brand` plugin
([Miragon/corporate-identity](https://github.com/Miragon/corporate-identity)). Every product, its
target, title, claim, icon and the recipe's options are in
[`.miragon/product-shots.yaml`](.miragon/product-shots.yaml); `skillVersion` is the skill release
the images were made with. Each modeler's VS Code images show its demo workspace in
`modelers/<modeler>/docs/demo/`; the board has no store images yet. Build
the VSIX (`npm run <modeler> package:vscode`) and the Orca plugins
(`npm run <modeler> build:orca`) first, then, from the repository root:

```sh
node <miragon-brand plugin>/skills/product-shots/scripts/listing.mjs --product wardley-maps-vscode
node <miragon-brand plugin>/skills/product-shots/scripts/listing.mjs --check
```

VS Code runs headless (`code serve-web`), so the VS Code images can be made on the Mac. Orca runs
only in a Linux container, see the skill's `references/orca.md`. `--check` reports a newer skill
than `skillVersion`: then make the images again and raise `skillVersion`.

## Pre-commit hook

`npm ci` installs one Husky hook. It runs Oxlint and Prettier on the staged files (lint-staged with
the root config), `npm run lint` of every modeler with staged files and `npm run lint:shared`
(Oxlint and the type check of the shared packages, and knip) when `packages/`, `test/` or `tooling/`
change.
It runs **no** tests, builds or dependency-cruiser. Never bypass it with `--no-verify`.

## Commits and pull requests

- **Conventional Commits**, checked on the pull request title: `feat`, `fix`, `chore`, `docs`,
  `refactor`, `ci`, `build`, `test`, `revert`. The scope names the area: a modeler, `api`, `shell`,
  `operations` or `plugin`, e.g. `feat(wardley-maps): add an inertia decorator`.
- **Signed commits:** `git commit -S`; after a rebase, sign again with `git rebase -S`.
- **Branches:** branch off `main`, keep pull requests small, and open them into `main`. They are
  squash-merged with the title as the subject. More than one changelog entry or breaking change
  goes into a `BEGIN_COMMIT_OVERRIDE` block, see
  [docs/ci-and-releases.md](docs/ci-and-releases.md#begin_commit_override).
- **Before you open one:** `npm run format:check`, `npm run lint`, `npm test`, and for what you
  touched the modeler's `depcruise`, `test:browser` and `test:e2e`. For a change to an extension, a
  DSL, a schema model or a dependency also `test:vscode:docker`; for a change to `packages/` the
  modelers' kits, `npm run test:browser:shared` and `npm run publint`.

## Releases

[release-please](https://github.com/googleapis/release-please) keeps one release pull request for
the whole suite. A commit releases every package whose files it touches: `feat` a minor, `fix` a
patch, a breaking change a major (a minor on 0.x); `chore`, `ci`, `docs`, `test`, `build` and
`refactor` release nothing. Never edit a version or a `CHANGELOG.md` by hand. Every new
`@deprecated` gets an issue that names its target version. Details, publishing and the first
release of a new npm package are in [docs/ci-and-releases.md](docs/ci-and-releases.md).

A modeler can be on `main` before it is public: while `HELD_BACK` in
`.github/scripts/release-plan.mjs` names it, a release tags its components and publishes nothing
of it ([a modeler that is held back](docs/ci-and-releases.md#a-modeler-that-is-held-back)).
Domain Storytelling is held today; the board was, until the pull request that made it public.

`@miragon/modeler-api` is on 2.x: a new optional surface of the contract or kit is a `feat`; a new
required member, a stricter law or a breaking change to the kit's harness is breaking (`feat!:`).
A requirement the contract text does not state yet ships as a RECOMMENDATION whose kit case only
advises, and becomes a law in the next major. A change to the contract text edits its JSDoc in
`packages/api/src/` and its section of the [package README](packages/api/README.md) together: an
editor shows the one, npm and GitHub the other.

A kit case lives in the module of its law or surface under `packages/api/src/conformance/`
(`l1-silent-import.ts` to `l7-no-trace.ts`, `elements.ts`, `keys.ts`, `destroy.ts`, …), the helpers
several modules share in `support.ts`, `user-input.ts` and `hosts.ts` (the hosts `attachedHost()`
makes), the merge kit in `merge-cases.ts`; `conformanceCases()` in
`packages/api/src/conformance.ts` lists every case in the order a runner shows it.

A new kit case needs a saboteur flaw in `packages/api/test/reference-modeler.ts` and its exact
failure set in `packages/api/test/saboteurs.conformance.test.ts`, so CI proves the case bites. An
accepted implementation choice gets a variant that fails nothing, in
`packages/api/test/conformance.test.ts`; a RECOMMENDATION a variant that advises exactly once, in
`packages/api/test/recommendations.conformance.test.ts`. Cases that need a DOM get their saboteurs
in the jsdom suites `packages/api/test/{keys,appearance,user-action}.conformance.test.ts`. A new
merge case needs a broken merge that fails it in `packages/api/test/merge-cases.test.ts`; the merge
helpers' tests are in `packages/api/test/merge.test.ts`.

## The operations kit

`@miragon/modeler-operations` (`packages/operations`) came from designIQ, where its engine checks
were measured against designIQ's engines. Until each notation's swap, the files it copied change
only for one of the eight reasons of
[moved as measured](modelers/board/AGENTS.md#the-rule-of-this-port-moved-as-measured), a fix only
with the owner's decision and a test that fails without it
([the package README](packages/operations/README.md#moved-as-measured)).

A new engine check (a `K` case of `CONFORMANCE` in
`packages/operations/src/conformance/kit-conformance.ts`) needs a saboteur: a bug of the toy engine
(`Bugs` in `src/conformance/kit-toy.ts`) that fails exactly that check, asserted with the check's
own message in `packages/operations/test/kit-conformance.test.ts`, so CI proves the check bites. Of
the checks that came from designIQ, K4, K5, K8, K9, K10 and K17 have one; K1, K2, K3, K6, K7, K11,
K13, K14, K15 and K18 do not yet.

A modeler's operations package (`modelers/<modeler>/packages/operations`, so far
[`@miragon/team-topologies-operations`](modelers/team-topologies/packages/operations/README.md),
[`@miragon/context-maps-operations`](modelers/context-maps/packages/operations/README.md),
[`@miragon/value-chain-operations`](modelers/value-chain/packages/operations/README.md) and
[`@miragon/board-operations`](modelers/board/packages/operations/README.md)) builds on
the kit and binds its checks to its own engine in `test/engine.conformance.test.ts`. Its engine,
reading and tests are copied from designIQ under the same rule.

## Finding codes

A modeler's parser reports what it could not read as it was written, and each finding carries a
`code` for the programs that read it. A host switches on the code; the message is for people and
may be reworded in any release. Every modeler names its codes in one grammar, so a host that reads
several notations (a validator, the Confluence app) sorts their findings alike:

- A code is `<subject>-<problem>`, in kebab-case (`^[a-z0-9]+(-[a-z0-9]+)*$`).
- The **subject** comes first and says what the finding is about, in the notation's words and in
  one word or more: a statement, a keyword, a name, a link, a value, a block (`link-name`,
  `pipeline-block`, `arrow-target`).
- The **problem** comes last, from the one vocabulary below:

| Problem            | The finding                                                                        | For example                                         |
| ------------------ | ---------------------------------------------------------------------------------- | --------------------------------------------------- |
| `unknown`          | a keyword, statement, style or level the format does not know                      | `statement-unknown`, `style-unknown`                |
| `unreadable`       | something that is there but does not read: a number, a line, an id, a size         | `number-unreadable`, `line-unreadable`              |
| `missing`          | a part the statement needs is absent                                               | `link-name-missing`, `pipeline-range-missing`       |
| `not-found`        | a reference whose target is not in the model                                       | `link-element-not-found`, `url-reference-not-found` |
| `duplicate`        | a name or an id used twice, or a pair connected twice, where it must be unique     | `id-duplicate`, `interaction-duplicate`             |
| `repeated`         | a statement given again where only one counts                                      | `config-repeated`, `evolve-repeated`                |
| `not-allowed`      | allowed elsewhere, not here, so the parser leaves it out                           | `pin-not-allowed`                                   |
| `misplaced`        | allowed elsewhere, not here: read as something else, or as if it were in its place | `suffix-misplaced`, `interaction-misplaced`         |
| `ignored`          | text the parser reads past                                                         | `text-before-ignored`, `block-open-ignored`         |
| `unclosed`         | a block or a comment without its end                                               | `pipeline-block-unclosed`                           |
| `clamped`          | a value outside its range, read as the nearest value inside it                     | `coordinate-clamped`                                |
| `replaced`         | a statement that replaces what an earlier one set                                  | `method-replaced`                                   |
| `escaped`          | text written with look-alike characters, so that it reads back the same            | `comment-marker-escaped`                            |
| `reserved`         | a name or an id the format keeps for itself                                        | `id-reserved`                                       |
| `empty`            | a value with nothing in it: a name of only line breaks, an empty or reversed range | `name-empty`, `pipeline-range-empty`                |
| `outside-limits`   | a value beyond the limits the canvas draws                                         | `size-outside-limits`                               |
| `not-whole-pixels` | a size in fractions of a pixel                                                     | `size-not-whole-pixels`                             |

A code names one kind of finding and stays as it is. Renaming or removing a released code breaks
every host that switches on it, so it is a breaking change of the package that exports it; before
its first release, a code may still be renamed. Two findings whose outcomes differ (a line kept as
written, a line read as another statement) get two codes.

A modeler whose parser has codes exports them as a list and as their union
(`PARSE_DIAGNOSTIC_CODES`, `ParseDiagnosticCode`), documents each code in its DSL's README, and
tests in the test of the file that lists them (Event Storming's `test/diagnostic-codes.test.ts`) that every code fits this grammar. That test
holds the vocabulary as its own list, `PROBLEMS`: a finding that no problem above fits adds one to
this table, with its meaning, and to that list, in the pull request that needs it. The C4 model's
codes (`DiagnosticCode` of `@miragon/c4-schema-model`) were released before this grammar and keep
their names until a release that may break them.

## Claude Code plugins

[`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json) (`modeler-suite`) lists
`modeler-kit` and the plugins of Wardley Maps, Event Storming and Team Topologies. Plugin and skill
names are public: never rename one. After editing a plugin, run `claude plugin validate .` and
`claude plugin validate <plugin directory> --strict`. The modelers' skills are guarded by their
modelers' tests; maintaining the modeler-kit and its template is described in
[plugins/modeler-kit/CONTRIBUTING.md](plugins/modeler-kit/CONTRIBUTING.md).

## Design system

All UI follows the Miragon design system (skill `miragon-brand:modeler-tool-design`). Every
renderer vendors its `cd-tokens.generated.css`, `cd-tokens.generated.json` and `cd-canvas.css`
unchanged into `packages/renderer/src/theme/` (the renderers of the board and of Domain
Storytelling the two token files only): to
update, re-copy them with `node <miragon-brand plugin>/scripts/brand-assets.mjs .` (the copies are
listed in
[`.miragon/brand-assets.yaml`](.miragon/brand-assets.yaml), their checksums in
`.miragon/brand-assets.sha256`, which CI checks) and follow the modeler's `CONTRIBUTING.md`. Never
edit them by hand.

[`.miragon/brand.json`](.miragon/brand.json) turns on brand-lint for the whole suite (plugin
`miragon-brand` 1.7.0 or later). Claude Code runs it on every file it writes; by hand:

```sh
node <miragon-brand plugin>/scripts/brand-lint.mjs $(git ls-files -co --exclude-standard)
```

Fix every hard finding. An intended notation colour goes between `// brand-lint-disable` and
`// brand-lint-enable`, under a comment that says why. Keep the one root config: never add one
under `modelers/`.
