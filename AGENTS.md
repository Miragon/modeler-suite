# AGENTS.md

The Miragon modeler suite: the collaborative-modeler contract `@miragon/modeler-api`, the shared
chrome `@miragon/modeler-shell`, the diagram-js kit `@miragon/modeler-diagram-js`, the kit of every
operations package `@miragon/modeler-operations`, and the modelers built on them: eight notations
(Wardley Maps, Event Storming, Team Topologies, Context Maps, Value Chain, C4 model, Business Model
Canvas, Domain Storytelling) and the board. Each of the first seven is one notation on
[diagram-js](https://github.com/bpmn-io/diagram-js) (MIT): DOM-free model packages, a renderer, a
web app and a VS Code extension. Domain Storytelling draws with Miragon's
[egon-core](https://github.com/Miragon/egon-core), the core of egon.io (GPL-3.0-or-later, itself
on diagram-js), which its renderer package wraps for the shell; it is **in progress and held
back** from publishing. The board is a canvas of a repository's own files on
[React Flow](https://github.com/xyflow/xyflow) (MIT) that shows the models of the seven in place,
and BPMN files through Miragon's `@miragon/bpmn-modeler` from npm;
it is **a preview, in progress**. One npm workspace, one lockfile, one pre-commit hook; every
package keeps its own version, npm name and extension id.

**Licence.** The suite is MIT, except `modelers/domain-storytelling`, which is GPL-3.0-or-later
because it bundles egon-core: its own `LICENSE`, and `"license": "GPL-3.0-or-later"` in each of its
`package.json` files. No code outside that folder imports it, and the board (MIT) does not carry
it (`NOT_ON_THE_BOARD` in `modelers/board/apps/editors/build/aliases.mjs`).

The rules below hold everywhere. **Before working in a modeler, read its `AGENTS.md`** for what is
special to its notation (packages, DSL or file format, renderer architecture, tests).

## Where things are

| Path                              | What                                                                                                                                                                             | Agent notes                                                                                                                     |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `packages/api`                    | `@miragon/modeler-api`: the contract and its conformance kit, 0 runtime dependencies                                                                                             | [README](packages/api/README.md)                                                                                                |
| `packages/shell`                  | `@miragon/modeler-shell`: chrome, shell conformance kit, VS Code smoke driver                                                                                                    | [README](packages/shell/README.md), [API](packages/shell/API.md)                                                                |
| `packages/diagram-js`             | `@miragon/modeler-diagram-js`: what every diagram-js renderer shares (edit lock, property command, palette toolbar and tooltip, key scope, contract plumbing)                    | [README](packages/diagram-js/README.md)                                                                                         |
| `packages/operations`             | `@miragon/modeler-operations`: the engine kit, the reading kit and the engine conformance kit every operations package builds on, moved as measured from designIQ                | [README](packages/operations/README.md)                                                                                         |
| `modelers/wardley-maps`           | Wardley Maps, `.wmap` / `.owm`                                                                                                                                                   | [AGENTS.md](modelers/wardley-maps/AGENTS.md)                                                                                    |
| `modelers/event-storming`         | Event Storming, `.storm`                                                                                                                                                         | [AGENTS.md](modelers/event-storming/AGENTS.md)                                                                                  |
| `modelers/team-topologies`        | Team Topologies, `.tt` / `.ttm.json`                                                                                                                                             | [AGENTS.md](modelers/team-topologies/AGENTS.md)                                                                                 |
| `modelers/context-maps`           | Context Maps, `.cm` / `.cm.json`, Context Mapper `.cml`                                                                                                                          | [AGENTS.md](modelers/context-maps/AGENTS.md)                                                                                    |
| `modelers/value-chain`            | Value Chain, `.vc` / `.vc.json`                                                                                                                                                  | [AGENTS.md](modelers/value-chain/AGENTS.md)                                                                                     |
| `modelers/c4`                     | C4 model, `.c4` / `.dsl` (Structurizr DSL, read and written losslessly)                                                                                                          | [AGENTS.md](modelers/c4/AGENTS.md)                                                                                              |
| `modelers/business-model-canvas`  | Business Model Canvas, `.bmc` (YAML: the nine blocks and their stickies)                                                                                                         | [AGENTS.md](modelers/business-model-canvas/AGENTS.md)                                                                           |
| `modelers/domain-storytelling`    | Domain Storytelling, `.egn` (egon.io's JSON), drawn by egon-core. **GPL-3.0-or-later; in progress, held back**                                                                   | [AGENTS.md](modelers/domain-storytelling/AGENTS.md)                                                                             |
| `modelers/board`                  | The board, `.board` (one JSON line per element), on React Flow: a canvas of a repository's own files. **A preview, in progress**                                                 | [AGENTS.md](modelers/board/AGENTS.md)                                                                                           |
| `extensions/modeler-collection`   | the VS Code extension pack of every published Miragon modeler, `miragon-modeler-collection`                                                                                      | `test/modeler-collection.test.ts`                                                                                               |
| `plugins/modeler-kit`             | Claude plugin: the `new-modeler` skill and its template                                                                                                                          | [README](plugins/modeler-kit/README.md)                                                                                         |
| `.claude-plugin/marketplace.json` | the suite's one Claude plugin marketplace (`modeler-suite`)                                                                                                                      |                                                                                                                                 |
| `.miragon/brand.json`             | the suite's one brand-lint config (see [Design system](#design-system-mandatory))                                                                                                |                                                                                                                                 |
| `.miragon/product-shots.yaml`     | the store images (VS Code Marketplace, Orca) made with the `miragon-brand:product-shots` skill                                                                                   | [CONTRIBUTING](CONTRIBUTING.md#store-images)                                                                                    |
| `tooling/`                        | the Oxlint and dependency-cruiser presets every modeler's config calls, and `ThirdPartyNotices`, which writes the extensions' license notices (the board has its own)            |                                                                                                                                 |
| `test/`                           | repository-level checks: modeler-kit drift, modeler boundaries, the dependency-cruiser rules' guards, Dependabot auto-merge, brand-lint config, CI path decisions                |                                                                                                                                 |
| `docs/`                           | the VitePress docs site (https://miragon.github.io/modeler-suite/): [shell implementation notes](docs/shell/implementation-notes.md), [CI and releases](docs/ci-and-releases.md) | own npm project: `npm ci` and `npm run dev` in `docs/`; the Miragon docs kit comes from the npm package `@miragon/docs-starter` |

Each modeler folder holds `packages/` (its npm libraries), `apps/webapp`, `apps/vscode`, `e2e/`
(Playwright), `example/`, `docs/`, its `README.md`, `AGENTS.md`, `CONTRIBUTING.md` and
`.claude/rules/`. Its `package.json` is the private workspace `@miragon/<modeler>-modeler-workspace`
whose scripts run that modeler's checks. The board's `docs/` holds the parts of its guide, and no
demo or screenshots yet. Domain Storytelling has no `docs/` yet, while it is held back.

## Commands

Requirements: Node `^22.22.2 || >=24.15.0`, npm. Everything runs from the repository root.

- Setup: `npm ci`, then `npm run build:shared`. The modelers link `@miragon/modeler-api`,
  `@miragon/modeler-shell` and `@miragon/modeler-diagram-js` from this workspace and read their
  `dist`, so build them again after changing them. `build:shared` builds
  `@miragon/modeler-operations` too, whose `test:dist` (part of `npm test`) runs on its `dist`.
  Wardley Maps, Event Storming, Value Chain and C4 also resolve their own packages from `dist` in
  their unit tests: `npm run <modeler> build` first. Team Topologies, Context Maps, Business Model
  Canvas, Domain Storytelling and the board consume their packages from source.
- One modeler: `npm run <modeler> <script>` with the aliases `wardley-maps`, `event-storming`,
  `team-topologies`, `context-maps`, `value-chain`, `c4`, `business-model-canvas`, `board`,
  `domain-storytelling` (e.g. `npm run wardley-maps test`). All nine: `npm run modelers <script>`.
  One workspace: `npm run <script> -w <name or path>`. A flag
  after an alias never reaches the script, since npm takes it for an option of its own: npm 10
  and 11 (Node 22, 24 and 26) drop it and run the whole script, npm 11 after a warning; npm 12
  stops with `EUNKNOWNCONFIG`; `-g` means `--global`. Give flags to the workspace instead:
  `npm run test:e2e -w modelers/<modeler>/e2e -- --project=<name> --grep "<title>"` for
  Playwright, `npm run <script> -w @miragon/<modeler>-modeler-workspace -- <flags>` for the
  modeler's own scripts (e.g. `test:vscode:docker -- --env VSCODE_SMOKE_KEEP=1`; the path
  `modelers/<modeler>` would also select every workspace beneath it, and those without the script
  fail the run).
- Per modeler: `build`, `build:webapp`, `build:vscode`, `package:vscode`, `typecheck`, `lint`
  (Oxlint + type check), `test` (Vitest unit), `test:browser` (Vitest in Chromium, the contract's
  conformance kit), `test:e2e` (Playwright: the web app and the VS Code webview, the shell's kit;
  in the board its own specs instead), `test:vscode` and `test:vscode:docker` (the packed extension
  in a real VS Code), `depcruise`, `format`, `format:check`, `dev:webapp`, `dev:webapp:plain` (not
  in value-chain, business-model-canvas, board and domain-storytelling, whose `dev:webapp` is plain
  Vite), `dev:vscode`.
- Root: `npm run build` (shared, modelers, apps), `npm test` (shared packages, the kit also on its
  build, plugin drift test, every modeler's unit tests), `npm run lint` (`lint:shared`: Oxlint and
  the type check of the shared packages and knip over the whole suite, then every modeler's
  `lint`), `npm run typecheck`, `npm run format` / `format:check`, `npm run depcruise`,
  `npm run knip` (files, dependencies and exports nobody uses, `knip.ts`), `npm run publint`,
  `npm run test:plugin`,
  `npm run test:browser`, `npm run test:e2e`, `npm run package:vscode`.
- **Never run `test:vscode` on the user's Mac**: it opens a VS Code window that takes the focus.
  Run `npm run <modeler> test:vscode:docker` (needs Docker, no window) or leave it to CI, and ask
  first if a real window is unavoidable. Its command is the shell's bin, which `npm ci` links only
  when `packages/shell/dist` exists: after a fresh `npm ci` and `npm run build:shared`, run
  `npm rebuild @miragon/modeler-shell` once.
- The pre-commit hook runs lint-staged with the root config only (`--config package.json`: Oxlint
  and Prettier on staged files under the root `.prettierignore`, which keeps the new-modeler
  template's Markdown placeholders; the template's own config is for the repository it starts),
  `npm run lint` of every modeler whose files are staged and `npm run lint:shared` when `packages/`,
  `test/` or `tooling/` change. It runs **no** tests, builds or dependency-cruiser: run `npm test`
  (and the affected modeler's `test:browser`, `test:e2e` and `depcruise`) yourself before pushing.
  Never bypass it with `--no-verify`.

## Boundaries

- **Architecture rules.** [docs/architecture/rules.md](docs/architecture/rules.md) holds the suite's
  rules for packages (S1 to S8), folders (F1 to F4), classes and modules (C1 to C11) and tests
  (T1): the modeler preset of `tooling/dependency-cruiser.cjs`, the Oxlint plugin
  `tooling/oxlint-plugin-encapsulation.mjs` and the scans of `test/encapsulation.test.ts` and
  `test/test-mapping.test.ts`, each probed by a guard test, and knip (`knip.ts`) for C9: no file,
  dependency or export nobody uses. Every function in `src` has an owner, a class, but for a
  workspace's entries, React components and hooks (C11); every test is named after the file of
  `src` or the build script (`.mjs`) it tests (T1).
  Every root meets every rule, with no list of known breaks: a new break fails `lint`, `depcruise`,
  `npm run knip` or `npm run test:plugin`, so fix the code; a rule changes only with its guard test,
  in the same commit. Where knip cannot see a use (a file a build reads by path, a binary of the
  system), `knip.ts` names that one case with a comment that says why, never a broad ignore.
- **DOM boundary (P1), per modeler.** These packages must never import `diagram-js` or DOM libraries
  (`tiny-svg`, `min-dom`) and never use `window` / `document`:

  | Modeler               | DOM-free packages                                            |
  | --------------------- | ------------------------------------------------------------ |
  | Wardley Maps          | `schema-model`, `dsl`                                        |
  | Event Storming        | `schema-model`, `dsl`                                        |
  | Team Topologies       | `schema-model`, `operations`                                 |
  | Context Maps          | `schema-model`, `cml`, `operations`                          |
  | Value Chain           | `schema-model`, `operations`                                 |
  | C4 model              | `schema-model`, `dsl`, `layout`                              |
  | Business Model Canvas | `schema-model`, `dsl`                                        |
  | Modeler Board         | `schema-model`, `files`, `operations`                        |
  | Domain Storytelling   | `schema-model` (egon-core only through `egon-core/document`) |

  Oxlint (`no-restricted-imports` / `no-restricted-globals`) and dependency-cruiser enforce it, so a
  violation fails `npm run <modeler> lint` and `npm run <modeler> depcruise`. Both configs come from
  the presets in `tooling/`; a modeler names its DOM-free packages once, in `modelerSuite` of its
  `package.json`, and adds only its own rules. `test/modeler-boundaries.test.ts`
  (`npm run test:plugin`) runs every modeler's configs against these rules. The renderer and the
  apps are the DOM side, and so is the board's `host` package. Keep each DSL round-trip lossless and
  each JSON serialization deterministic.

- **Contract.** Every renderer implements `@miragon/modeler-api`
  (`createCollaborativeModeler` / `createCollaborativeViewer` in
  `packages/renderer/src/collaborative/`) and runs its conformance kit in `test:browser`; a skipped
  case or an advisory fails the run. The board deviates, with an end: it ships no viewer and binds
  the kit with seven pinned skips ([its guide](modelers/board/AGENTS.md#tests)). The DOM-free
  packages may import the contract's **types only**, but for a format package's notation entry
  (`src/notation/`, the `NotationDescriptor` its `./notation` export gives the hosts), which builds
  on the contract's merge functions and `ModelOutline`; Domain Storytelling's takes egon-core's
  merge from `egon-core/document`, which needs no diagram-js and no DOM. The
  contract has no runtime dependencies; its laws, versioning and the rule for a new kit case are in
  [packages/api/README.md](packages/api/README.md) and [CONTRIBUTING.md](CONTRIBUTING.md).
- **Shell and kit.** Only the apps (`apps/webapp`, `apps/vscode`) and the `e2e/` suites import
  `@miragon/modeler-shell`; **no package under `modelers/*/packages/` does** (Oxlint and
  dependency-cruiser). A renderer takes what every diagram-js modeler shares (the edit lock, the
  property command, the palette toolbar and tooltip, the key scope, the contract's plumbing) from
  `@miragon/modeler-diagram-js`, never a copy of its own; the kit takes only types from the
  contract and knows neither the shell nor a modeler (S5, its `.dependency-cruiser.cjs`, guarded
  by `test/diagram-js-boundaries.test.ts`). A renderer hands the chrome structurally typed parts (menu entries, dialogs,
  legend rows, a read-only lock) and never the shell's own types. Both apps of every modeler mount
  the shell and run its conformance kit in the e2e projects `webapp` (`chromium` in Context Maps)
  and `vscode-webview`. The board deviates, with an end: under the shell it keeps a toolbar of its
  own, and its e2e projects run the board's own specs, not the kit
  ([its guide](modelers/board/docs/ide-editor.md#three-deviations-under-the-shell-each-with-an-end)). The
  shell itself has zero runtime dependencies and a DOM-free `src/core`;
  `test/shell-package-boundaries.test.ts` enforces the first, the shell's
  `.dependency-cruiser.cjs` the second and its other layers, guarded by `test/shell-boundaries.test.ts`.
- **Shared code changes reach every modeler at once.** The modelers pin the workspace's current
  `@miragon/modeler-api`, `@miragon/modeler-shell` and `@miragon/modeler-diagram-js` and npm links
  them, so a change in
  `packages/` is live in all nine: rebuild (`npm run build:shared`) and run the affected modelers'
  `test:browser` (contract) or `test:e2e` (shell) before pushing, and `npm run test:browser:shared`
  (the shell's `./export` and palette skin in Chromium and WebKit) after a change to the shell.
- **Operations kit.** `@miragon/modeler-operations` (`packages/operations`) knows no notation and
  nothing of designIQ: no modeler's package or app, no BPMN or DMN library, no `@designiq/*` or
  `@miragon/design-iq-*` (dependencies run from designIQ to the suite only). Its root entry imports
  no Node builtin and no DOM library, so a host runs it in a worker, a browser or an MCP App
  widget; only `./conformance` is Node's. `packages/operations/.dependency-cruiser.cjs` holds these
  rules and `test/operations-boundaries.test.ts` probes them. The kit was moved from designIQ, so
  until each notation's swap (designIQ taking that notation's engine from the suite) the rule
  [moved as measured](modelers/board/AGENTS.md#the-rule-of-this-port-moved-as-measured) covers
  every file it copied: a line changes only for one of its eight reasons, a fix only with the
  owner's decision and a test that fails without it
  ([its README](packages/operations/README.md#moved-as-measured)).
  The operations packages' tests also run on Windows (CI job `operations-windows`).
- **Operations packages.** A modeler's `packages/operations` is its notation's engine and reading
  for a host without a canvas, on the kit and the modeler's schema model: Team Topologies'
  `@miragon/team-topologies-operations`, Context Maps' `@miragon/context-maps-operations`, Value
  Chain's `@miragon/value-chain-operations` and the board's `@miragon/board-operations`. It is
  DOM-free, ESM only and copied from designIQ as the kit was, under the same rule. Its `src` imports
  no Node builtin and never the kit's `./conformance`, nothing in it imports designIQ, and no other
  workspace of the modeler imports it (S8, in the modeler preset, probed by
  `test/operations-boundaries.test.ts`). Its tests run the kit's checks on its engine. A new one
  joins the CI job `operations-windows`.
- **A change to a modeler reaches the board.** `modelers/board/apps/editors` is the one workspace
  that imports other modelers: it bundles the seven renderers from source, and the board's tests
  read the other modelers' example files and the suffixes their VS Code extensions open. A change
  under a modeler's `packages/` or `example/`, or to its `apps/vscode/package.json`, therefore runs
  the board's jobs in CI as well (`.github/scripts/ci-paths.sh`): run the board's unit and browser
  tests before pushing one ([its guide](modelers/board/AGENTS.md#commands) says how).

## Dependencies

- Pin `dependencies` and `devDependencies` to **exact** versions, no ranges (`^`, `~`, `>=`, `*`);
  the root `.npmrc` sets `save-exact=true`. Internal `@miragon/*` dependencies, the shared packages
  included, pin the current version of that workspace (npm links the workspace because it satisfies
  the pin). CI checks exact pins with
  [`Miragon/actions/pin-npm-dependencies`](https://github.com/Miragon/actions/tree/main/pin-npm-dependencies) (`pin-check`,
  see [docs/ci-and-releases.md](docs/ci-and-releases.md)), which reads `dependencies` and
  `devDependencies`.
- **Exception: `peerDependencies`.** Runtime libraries a consumer shares (`zod`, the
  `diagram-js` / `didi` / `tiny-svg` ecosystem, and for the board's renderer `yjs`, `react`,
  `react-dom` and `@xyflow/react`) are **ranged** peers so a host dedupes them against its own
  copy: a second `zod` or diagram-js breaks `instanceof`, schema identity and the DI injector, a
  second Yjs the board's `instanceof Y.Map` and a second React every hook. Each ranged peer is
  mirrored by an exact `devDependency`, and the bundling apps (`webapp`, `vscode`) declare it as an
  exact `dependency`. Neither npm nor pin-check notices a peer range that rejects those exact
  versions; the peer-dependency tests of the Wardley Maps, Event Storming, Context Maps, C4 and
  board renderers do. Details per modeler in its `.claude/rules/package-json-fixed-versions.md`.
  Business Model Canvas has no ranged peers: every one of its workspaces is `private` and publishes
  nothing to npm, so no host dedupes its packages, and its apps bundle them from source with exact
  `dependencies` only. Of the board, the schema model, the operations package and the renderer are
  public; its files and
  host packages and its apps stay `private`. Domain Storytelling is `private` throughout too, with
  no ranged peers, and takes `egon-core` as the exact URL of a GitHub release archive
  (`https://github.com/Miragon/egon-core/releases/download/v<version>/egon-core-<version>.tgz`),
  which pin-check accepts and Dependabot never updates: a new egon-core release is a manual bump
  (`min-release-age` does not reach a URL, so the cooldown does not apply: egon-core is Miragon's
  own release, taken on purpose and reviewed in the bump's pull request). egon-core itself follows
  the suite's supply-chain rules in Yarn's terms (its ADR ENG-1, [egon-core#471](https://github.com/Miragon/egon-core/pull/471)): no npm version younger than 7
  days (its own contract included), no install script of a dependency unless listed, a 7-day
  Dependabot cooldown. egon-core pins `diagram-js` and `@miragon/modeler-api` itself. It has to
  follow a diagram-js bump, or npm installs a second copy; a contract bump it follows when it is
  ready, since a second copy of the contract is allowed (hosts match `meta.apiVersion` on the
  major, `isMergeConflict` works across copies).
- The toolchain (TypeScript, Vitest, tsup, Vite, Oxlint, Prettier, Playwright, …) is pinned once in
  the root `package.json`; a workspace declares only what it alone needs. Keep `@playwright/test` in the `e2e` workspaces and `playwright-core` in
  `apps/vscode` on the root `playwright` version.
- A package built by tsup gets its declarations from `tsc -p tsconfig.build.json`, one `.d.ts`
  per source file, so every relative import in its `src` names its `.js` (`import/extensions`
  in Oxlint): a consumer on moduleResolution nodenext resolves the declarations only so. Where
  its `exports` name a `.d.cts`, `tooling/cjs-declarations.mjs` writes it as a re-export of the
  `.d.ts` beside it: a CommonJS consumer reads it on moduleResolution nodenext (TypeScript 5.8 or
  later) or with `skipLibCheck`, as Node's require of an ES module allows. The suite is on TypeScript 7.1, whose native compiler
  dependency-cruiser reads through `typescript/sync`; it reads none below 7.1, so never pin a
  7.0. The renderers keep `vite-plugin-dts`, which reads TypeScript's JavaScript API from
  `@typescript/typescript6`. The new-modeler template moves to 7.1 once its release is 7 days old.
- A root `overrides` entry also lifts a transitive dependency past a security advisory when no
  release of what pulls it in accepts the fix yet: `minimatch` 11.0.12 for GHSA-g3hv-75wg-m249,
  which `@vscode/vsce` and release-please still hold on 10.x or older, and past the advisories of
  11.0.3 to 11.0.9. Drop it once they accept 11.x: `npm explain minimatch` names the range each one
  asks for (`npm ls` shows only the overridden version). `test/root-overrides.test.ts` keeps every
  override exact and the advisories out of the lockfile.
- Supply chain (root `.npmrc`): npm installs no version younger than 7 days (`min-release-age`, as
  Dependabot's cooldown), and no install script of a dependency runs unless `allowScripts` in the
  root `package.json` names it (`strict-allow-scripts`, npm 12): today `esbuild`, `fsevents` and
  `@vscode/vsce-sign` are denied, as none needs its script here. A new dependency with an install
  script fails `npm ci` until it gets an entry there.
- Adding one: `npm install <pkg> -w <workspace>` from the root, then check the exact version in
  `package.json` against `npm ls <pkg>`.

## Git, pull requests, releases

- **Conventional Commits**, checked on the PR title: `feat`, `fix`, `chore`, `docs`, `refactor`,
  `ci`, `build`, `test`, `revert`. The scope names the area: a modeler (`wardley-maps`,
  `event-storming`, `team-topologies`, `context-maps`, `value-chain`, `c4`,
  `business-model-canvas`, `board`, `domain-storytelling`), `api`, `shell`, `diagram-js`,
  `operations` or `plugin`, e.g.
  `feat(wardley-maps): add an inertia decorator`.
- **Every commit is GPG-signed** (`git commit -S`); after rewriting history, sign again
  (`git rebase -S`).
- Pull requests are squash-merged with the PR title as the subject. More than one changelog entry,
  or more than one breaking change, goes into a `BEGIN_COMMIT_OVERRIDE` block at the end of the PR
  body ([CONTRIBUTING.md](CONTRIBUTING.md#commits-and-pull-requests)).
- **Releases:** every package and extension keeps its own version and `CHANGELOG.md`;
  [release-please](https://github.com/googleapis/release-please) keeps one release pull request for
  the whole suite. A commit releases the packages whose files it touches: `feat` a minor, `fix` a
  patch, a breaking change a major (a minor while a package is on 0.x); `chore`, `docs`, `ci`,
  `build`, `test` and `refactor` release nothing. Never bump a version or edit a `CHANGELOG.md` by
  hand. Workflows, publishing (npm, VS Code Marketplace, Open VSX, the web apps) and how to add a
  package are in [docs/ci-and-releases.md](docs/ci-and-releases.md).
- **A modeler can be held back from publishing; Domain Storytelling is today.** `HELD_BACK` in
  `.github/scripts/release-plan.mjs` names a modeler that is on `main` before it is public: a
  release then tags its components and publishes nothing of it, no npm package, no extension on a
  marketplace, no Orca plugin. The board stood there until the owner made it public. Putting a
  modeler on that list or taking it off is the owner's decision: never edit the list in passing
  ([docs/ci-and-releases.md](docs/ci-and-releases.md#a-modeler-that-is-held-back)).
- Every new `@deprecated` gets an issue that names its target version as a number, filed by the
  pull request that adds it ([CONTRIBUTING.md](CONTRIBUTING.md#releases)).

## Design system (mandatory)

All UI and visual work MUST follow the Miragon product design system. This is not optional. Source
of truth: the `miragon-brand:modeler-tool-design` Claude skill in
[Miragon/corporate-identity](https://github.com/Miragon/corporate-identity). If the plugin is
installed, the skill auto-loads on UI work; otherwise read the guide directly:
https://raw.githubusercontent.com/Miragon/corporate-identity/main/plugins/miragon-brand/skills/modeler-tool-design/assets/modeler-design-system.md

Install once: `/plugin marketplace add Miragon/corporate-identity` then
`/plugin install miragon-brand@miragon`.

- Each renderer vendors the skill's `cd-tokens.generated.css`, `cd-tokens.generated.json` and
  `cd-canvas.css` unchanged into `modelers/<modeler>/packages/renderer/src/theme/`, the shell into
  `packages/shell/fixtures/tokens/`. The renderers of the board and of Domain Storytelling vendor
  the two token files only, without `cd-canvas.css`. Never edit, reformat (they are
  Prettier-ignored) or fork a hex value: re-copy them with the `miragon-brand` plugin's `scripts/brand-assets.mjs`, which reads
  `.miragon/brand-assets.yaml`, and run the drift tests (`theme.sync`, `tokens.sync`).
- The chrome of both apps is the shell's (the board keeps a toolbar of its own beside it, see
  [Boundaries](#boundaries)); a renderer's own CSS reads only the `--cd-ui-*` roles and the
  mode-independent tokens (radii, shadows, motion). The one fixed value is guide §8's fill
  of a primary and a destructive button: `--cd-blau` (hover `--cd-blau-link`) and `--cd-danger`,
  with `--cd-weiss` text in both modes, as the dialogs of Wardley Maps, Team Topologies, Context
  Maps and C4 use it. Beside it, the name chip of a designIQ peer (the shell's presence overlay
  and the board's presence layer) sets `--cd-weiss` text on the peer's own colour, which designIQ
  tunes for white text, as designIQ draws it. The canvas draws light, exports stay light.
- The official notation colours of Team Topologies (`notation.ts` in its `schema-model`) stay as
  they are, for fidelity to the official templates. Its strokes below 3:1 on the canvas ground are
  an accepted exception, recorded in guide §10.6 since release 1.22.0; the modeler's
  `underlay` test lists them exactly. The notation colours of Context Maps (`notation-spec.ts`
  in its `schema-model`) follow conventions, not a template, so they may be tuned for contrast:
  text 4.5:1 and lines 3:1, no exception, checked by its colour tests (`contextColours`,
  `relationshipColours`, `palette-icons`) and `ContextMapsRenderer.browser`. A document serializes
  only an element's optional `fill` / `stroke` override, never a notation colour. C4 draws its
  default look in the roles only, as Structurizr's own default is monochrome; its Model menu entry
  "Apply C4 colours" writes the classic C4 palette, tuned for text 4.5:1 and lines 3:1
  (`C4_COLOUR_STYLES` in `notation.ts` of its `schema-model`, checked by its `notation` test and the
  renderer's `colour.browser` test), as Structurizr tag styles into the user's own
  `views { styles }`. That is a self-set colour (guide §10.6), and new workspaces carry the same
  block from the start, as every other modeler shows its notation colours; a workspace without
  styles is drawn in the roles. The design system covers everything else.
- Each modeler's `AGENTS.md` names its reference files and drift tests.
- The root [`.miragon/brand.json`](.miragon/brand.json) turns on the plugin's brand-lint hook: after
  every file Claude writes or edits, it reports each hard finding back to Claude, which fixes it
  before going on. The hook needs Node and the `miragon-brand` plugin in 1.7.0 or later, installed
  for your user as above (the repository adds no `.claude/settings.json`). Older releases do not
  know the status colours the palettes use and report them; update with
  `claude plugin marketplace update miragon` and `claude plugin update miragon-brand@miragon`. The
  hook takes the nearest `.miragon/brand.json` and never merges, so the root file is the one config
  of the suite: never add one under `modelers/` (the new-modeler template's copy is for the
  repository it starts). The modelers are English, so A1, A3, A4, A7 and A11 are off (guide §2);
  C5, A2 (no em dash as a connector), the anti-slop rules and the colour rules stay on. CHANGELOGs,
  third-party notices, tests, e2e suites, snapshots and fixtures are ignored. An intended notation
  colour sits between `// brand-lint-disable` and `// brand-lint-enable` (one line:
  `// brand-lint-disable-next-line`), under a comment that says why. Check the suite from the root
  with `node <miragon-brand plugin>/scripts/brand-lint.mjs $(git ls-files -co --exclude-standard)`:
  the CLI's own walk of `.` skips every dot folder and dot file (`.github`, `modelers/*/.claude`,
  the template's `.claude`, `.dependency-cruiser.cjs`), which the hook still checks.
  `test/brand-lint-config.test.ts` pins the config. brand-lint reads no JSON and only the colours
  of a `.ts` file, so strings there stay a review point.

## Claude Code plugins

- [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json) (`modeler-suite`) lists
  `modeler-kit` (`plugins/modeler-kit`), `wardley-maps-modeler`, `event-storming-modeler`,
  `team-topologies-modeler` and `business-model-canvas-modeler`
  (`modelers/<modeler>/plugins/<plugin>`). Install with
  `/plugin marketplace add Miragon/modeler-suite` and `/plugin install <plugin>@modeler-suite`.
  Value Chain's skill is a project skill in `modelers/value-chain/.claude/skills/`.
- Plugin and skill names are public: installed copies and other repositories use them, so never
  rename one. Keep the skills repository-independent: they also run in other repositories and in
  Miragon AI Design, where Claude writes the file and the modeler renders it.
- A marketplace entry carries no `version`. `modeler-kit` has none at all (installs follow the
  commits); the modelers' plugins keep theirs in `plugin.json`.
- Drift tests: `npm run test:plugin` (manifests of every listed plugin, the `new-modeler` skill and
  template); `npm run wardley-maps test` (every OWM example parses and round-trips, note colours);
  `npm run team-topologies test` (the `tt-format` checker against the schema model);
  `npm run business-model-canvas test` (every `bmc` example of its skills parses without a finding
  and is canonical).
  `claude plugin validate .` checks the marketplace; its one warning, modeler-kit's missing
  `version`, is intended.
- CI creates a modeler from the `new-modeler` template on the packed shared packages and runs its
  lint, tests, kits and builds (job `template`, `.github/scripts/template-instance.mjs`, see
  [docs/ci-and-releases.md](docs/ci-and-releases.md)); run the script locally to reproduce it. A
  breaking change to the contract or the shell that the template does not follow fails that job.

## Code style

- Write comments only when explicitly requested. Otherwise write self-explanatory code: descriptive
  function and parameter names, no abbreviations.
- If comments are needed, make them **why**-driven, not **how**.
- Oxlint is the one linter (`tooling/oxlint.mjs`, an `oxlint.config.ts` per root; Prettier
  formats). Each root's `lint` runs it with `--type-aware` (`oxlint-tsgolint`, which reads the
  tsconfigs by TypeScript 7's rules): the category correctness and what ESLint's and
  typescript-eslint's recommended sets add, `no-floating-promises`, `no-misused-promises` and
  `await-thenable`; the type-aware rules of correctness whose findings were idioms here are off,
  each under a comment that says why. A directive that turns a rule off says why
  (`// oxlint-disable-next-line <rule> -- <why>`), which `test/suite-architecture.test.ts` checks.
- Oxlint holds the sources (not the tests) of every modeler and the shared packages to complexity
  25, depth 6, 100 lines per function, 500 lines per file and four parameters, and allows no class
  of static members alone, private ones included (`sourceLimits` in `tooling/oxlint.mjs`, the lines without blanks and
  comments). A constructor that didi injects by position keeps its parameters behind
  `// oxlint-disable-next-line max-params -- didi injects the services by position`. A file that was over a limit when
  it came keeps a ceiling of its own in its `oxlint.config.ts` (`grandfatheredCeilings`), at the
  size it had: lower it when a change shrinks the file, never raise it, and split a function or a
  file instead of adding a ceiling.
- A parser's findings carry a `code` that hosts switch on, named `<subject>-<problem>` with a
  problem from one vocabulary for every modeler ([CONTRIBUTING.md](CONTRIBUTING.md#finding-codes)).
  Renaming a released code is a breaking change.
- Docs are English; German stays only where a file already is German.
