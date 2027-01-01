---
description: "How the Miragon Modeler Suite is tested and released: the CI jobs, release-please, and publishing to npm, the VS Code Marketplace, Open VSX and Netlify."
---

# CI, releases and publishing

How the suite is checked, released and published: one CI with one merge gate, one release
pull request for every package, extension and web app, and one Netlify site per web app. The
workflows live in [`.github/workflows/`](../.github/workflows), their logic in
[`.github/scripts/`](../.github/scripts), so it runs locally too.

| Event                        | Workflow                                                                                                                                                                              | Jobs                                                                                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| pull request                 | [`ci.yml`](../.github/workflows/ci.yml)                                                                                                                                               | `changes`, then what it reaches: shared, per modeler, template, docs, VS Code and Orca smokes; previews of the web apps it changes; always-on checks; `ci-ok`, the merge gate |
| pull request                 | [`pr-title.yml`](../.github/workflows/pr-title.yml), [`release-notes.yml`](../.github/workflows/release-notes.yml)                                                                    | `validate-pr-title` (required next to `ci-ok`), `breaking-changes`                                                                                                            |
| pull request, `main`, weekly | [`codeql.yml`](../.github/workflows/codeql.yml)                                                                                                                                       | `analyze` (not for a pull request that changes only prose)                                                                                                                    |
| Dependabot pull request      | [`dependabot-automerge-eligibility.yml`](../.github/workflows/dependabot-automerge-eligibility.yml), then [`dependabot-automerge.yml`](../.github/workflows/dependabot-automerge.yml) | `label-eligible`, then `auto-merge` of npm patch and minor updates                                                                                                            |
| push to `main`               | [`ci.yml`](../.github/workflows/ci.yml), [`release-please.yml`](../.github/workflows/release-please.yml), [`docs.yml`](../.github/workflows/docs.yml)                                 | CI as on a pull request; `plan`, `build / …`, `publish / …` when a release pull request is merged; the docs deploy when `docs/` changed                                       |
| Mondays                      | [`smoke-weekly.yml`](../.github/workflows/smoke-weekly.yml)                                                                                                                           | every modeler's VS Code smoke and every Orca plugin's smoke; an issue when one fails                                                                                          |

## CI and the merge gate

[`ci.yml`](../.github/workflows/ci.yml) runs on every pull request, every push to `main` and by hand. A new push to a pull request cancels its running checks. Pushes to `main` share
one group: a running check of `main` always finishes, and of the pushes waiting behind it only the
newest runs, so a burst of merges does not queue a full run per commit. CodeQL does the same; no
other run is ever cancelled or replaced.

### What a change runs

The first job, `changes` (`.github/scripts/ci-paths.sh affected`), compares the change with its base
commit and decides which jobs it can break:

| Changed path                                                                                                                                                                                          | Runs                                                                                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modelers/<m>/**`                                                                                                                                                                                     | the jobs of modeler `<m>` and its smokes                                                                                                                                                                      |
| `modelers/<m>/packages/**`, `modelers/<m>/example/**`, `modelers/<m>/apps/vscode/package.json`                                                                                                        | also the jobs of the board, which bundles the other modelers' packages from source and reads their example files and the suffixes their extensions open (not for `packages/operations`, which no app bundles) |
| `packages/**`, `.github/workflows/{ci,vscode-smoke,orca-smoke}.yml`, `.github/{actions,scripts}/**`, any other root file                                                                              | the shared jobs, the template job and every modeler                                                                                                                                                           |
| `plugins/modeler-kit/**`, `modelers/event-storming/packages/renderer/src/theme/**`                                                                                                                    | the template job (and, for the theme, Event Storming)                                                                                                                                                         |
| `docs/**`                                                                                                                                                                                             | the docs job                                                                                                                                                                                                  |
| `packages/operations/**`, `modelers/<m>/packages/operations/**`, and `modelers/<m>/packages/schema-model/**` or `modelers/<m>/vitest.config.ts` of a modeler with an operations package               | also the Windows job of the operations packages (as do the paths that run everything)                                                                                                                         |
| `docs/modelers/<m>/**`, the format page of modeler `<m>`                                                                                                                                              | also the jobs of modeler `<m>`, whose unit tests parse the page's examples                                                                                                                                    |
| `extensions/confluence/**`, `modelers/<m>/apps/confluence/**`, and `modelers/<m>/packages/**` (but `packages/operations`) or `modelers/<m>/apps/ide-editor/**` of a modeler with an `apps/confluence` | the Confluence job (as do the paths that run everything)                                                                                                                                                      |
| `modelers/<m>/docs/**`, Markdown at the root or at the top of a modeler, `LICENSE`, `plugins/**`, `test/**`, `extensions/**`, `.claude-plugin/**`, `.husky/**`, every other file under `.github/`     | nothing but the always-on jobs                                                                                                                                                                                |

Markdown elsewhere is no documentation here: skills under `modelers/<m>/plugins/` feed drift tests,
and a package or an extension ships its README. The always-on jobs read the rest: the
repository-level tests in `test/` check the plugins, the release config, the extension pack,
every modeler's manifests and boundaries, the brand-lint config and the workflows that CI does not
run, so a path that only they read needs no rule. The template job runs when the design-system
files it borrows change. A run without a base commit (started by hand, a new branch) and a base
that cannot be fetched run everything; so does any path no rule names.

### Jobs

- **Always** (`format-check`, `pin-check`, `skills-check`, `shared-test`, `dependency-review`):
  Prettier over the whole suite; exact pins in every `package.json` and every Playwright pin equal
  to the root's; the folder layout, frontmatter and length of every skill
  ([`Miragon/actions/validate-agent-skills`](https://github.com/Miragon/actions/tree/main/validate-agent-skills));
  Oxlint of modeler-api, modeler-shell, modeler-diagram-js, modeler-operations and
  modeler-confluence, the type check of each and of the root tests and knip over the whole suite,
  their unit tests (the operations kit's on its sources and then on its build, `test:dist`) plus
  `test:plugin`
  (the repository-level checks in `test/`: the modeler-kit and release-config drift tests, the
  manifests and skills of every plugin in the marketplace, every modeler's boundaries, the
  Dependabot auto-merge workflow, the path decisions of `ci-paths.sh` and the verdict of `ci-ok`),
  build, `publint` and the extension pack; `dependency-review` on pull requests.
- **Shared** (`shared-test-browser`, `shared-e2e`): the shell's browser tests
  (`test:browser:shared`: the PNG export and the palette skin in Chromium and WebKit, in the
  Playwright image of the root's `playwright` pin); the shell's Playwright suite in four shards,
  each of which runs a quarter of the other tests and then a quarter of the saboteurs that run the
  whole kit (sharded together, those all fell into one shard).
- **Per modeler**, a matrix over the modelers the change reaches: `modeler-check` (Oxlint, type
  check, dependency-cruiser, build, unit tests, web app build and `check:build`, VSIX via
  `package:vscode`), `modeler-test-browser` and `modeler-e2e` (in the Playwright image of the
  root's `playwright` pin). Every job builds the shared packages first. The Node version is the
  floor of the root's `engines.node`, raised to the modeler's own (Node 24.15.0 for context-maps).
- **Template** (`template`): a modeler created from the new-modeler template, to run what nothing
  else runs. The shared packages are built and packed as they are published (`npm pack` of
  `packages/api`, `packages/shell` and `packages/diagram-js`, so a release pull request tests the unreleased versions),
  `.github/scripts/template-instance.mjs` writes the template into a folder of the runner with the
  skill's `new-modeler.mjs`, copies the vendored `cd-tokens.generated.*` and `cd-canvas.css` of
  Event Storming's renderer into it (the template has none), points every dependency on the shared
  packages at the packs, installs without a lockfile, as a new modeler's first install does, and
  checks the lockfile for a copy from the registry. Then the instance runs `lint`, `depcruise`,
  `build`, `test`, `test:browser` (the contract's conformance kit), `test:e2e` (the shell's kit on
  the `web` host and on the `ide` host in the VS Code webview and the Orca editor), `build:webapp`,
  `check:build`, `build:vscode`, the VSIX (`package`) and the Orca plugin (`build:orca`), in the
  Playwright image of the root's `playwright` pin. The script runs locally too
  (`npm run build:shared`, then `node .github/scripts/template-instance.mjs <empty folder>`;
  `npx playwright install chromium` once). The drift test of `test:plugin` only type-checks the
  template against the sources.
- **Operations on Windows** (`operations-windows`, on `windows-latest`): the unit tests of
  `@miragon/modeler-operations` and of each modeler's operations package
  (`@miragon/team-topologies-operations`, `@miragon/context-maps-operations`,
  `@miragon/value-chain-operations`, `@miragon/board-operations`), on the sources with nothing
  built, at the floor of the root's `engines.node`, after a checkout that keeps the line endings as
  committed (the runner's Git writes CRLF otherwise). designIQ local runs the engines on Windows
  too, and the kit's tests spawn Node on its sources, read its fixture by URL and time its walks
  with Windows' own bound. The
  next modeler's operations package joins the job's step as it lands; a change under
  `packages/operations/` or `modelers/<m>/packages/operations/` starts it (decision 10 of
  [#755](https://github.com/Miragon/modeler-suite/issues/755)).
- **Confluence** (`confluence`): `@miragon/modeler-confluence` (Oxlint with its layer rules, type check, unit tests) and the Forge app in `extensions/confluence`, its own npm project: `npm ci`, the build (which checks `manifest.yml` against `notation-apps.mjs` and runs the app's dependency rules), its type check, its functions loaded in Node, then the harness spec against every notation the app carries, in the Playwright image of the root's `playwright` pin. It runs on the Node of the app's Volta pin, which Forge CLI needs. `forge lint` needs a Forge login, so it is no CI step: `forge deploy` runs it before every deploy.
- **Docs** (`docs`): the VitePress site in `docs/` as [`docs.yml`](../.github/workflows/docs.yml)
  deploys it from `main`: a build with the Miragon docs kit (`@miragon/docs-starter`), which fails
  on a dead link.
- **Web app previews** (`webapp-preview`): a preview of every web app the pull request changes, from the build `modeler-check` has checked, and one comment that lists them. See [Previews](#previews).
- **VS Code smoke** ([`vscode-smoke.yml`](../.github/workflows/vscode-smoke.yml)), called once with
  the modelers the change reaches: each packaged extension in a real VS Code under `xvfb`, on the
  newest stable release and on the oldest that `engines.vscode` accepts. Every run takes all of the
  driver's steps, its default since modeler-shell 0.8: besides open, edit, save, undo and the
  themes, the zoom and selection keys, the view and selection across a redo and an undo, and the
  workbench steps (reduced motion, a hidden tab and Developer: Reload Window). So does the smoke the
  release runs on the VSIX it publishes.
- **Orca smoke** ([`orca-smoke.yml`](../.github/workflows/orca-smoke.yml)), called once with the
  modelers the change reaches that have an Orca plugin: each plugin in the newest Orca and in the
  oldest its `engines.orca` accepts.

### `ci-ok`

`ci-ok` (`.github/scripts/ci-gate.sh`) is the merge gate; the ruleset requires it and the PR title
check `validate-pr-title`. It needs every other job of `ci.yml` (and fails if one is missing from
its `needs`), and it fails on any failed or cancelled job. Every job that needs another needs
`changes` alone, but for `webapp-preview`, which takes its builds from `modeler-check`, so a job
skipped because one it needs failed comes with that failure, and a skip passes.

### Template smoke

`template-vscode-smoke` runs the VS Code smoke of a modeler created from the template (the same
instance as the `template` job, its `test:vscode` under `xvfb-run -a`) on the newest stable VS Code
and on the oldest that the template's `engines.vscode` accepts, with every step of the driver like
the VS Code smoke. It runs whenever the `template` job does, on the runner image rather than the
Playwright image, because VS Code needs the image's X server and GTK libraries.
`template-orca-smoke` runs the same instance's `test:orca` under `xvfb-run -a` in the newest Orca
and in the oldest that the template's `engines.orca` accepts, like the Orca smoke.

The VS Code version and its cache come from [`.github/actions/vscode`](../.github/actions/vscode),
the Orca version and its extracted AppImage from Miragon/orca-plugin-kit's
[`setup-orca`](https://github.com/Miragon/orca-plugin-kit/blob/main/actions/setup-orca/action.yml),
for every smoke alike.

### Weekly smoke

[`smoke-weekly.yml`](../.github/workflows/smoke-weekly.yml) runs every modeler's VS Code smoke and
every Orca plugin's smoke on Mondays, with the lists of `ci-paths.sh modelers`, because a new VS Code
or Orca release can break them without a change here. A failure opens, or comments on, the issue
"Smoke: the weekly run failed", which names the smoke that failed.

## Releases

[release-please](https://github.com/googleapis/release-please) keeps one release pull request,
`chore: release main`, for the whole suite. Every package keeps its own version, changelog and tag:

| Component path                                                                 | Component (tag `<component>-v<version>`)                                   | Publishes                                           |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | --------------------------------------------------- |
| `packages/api`, `packages/shell`, `packages/diagram-js`, `packages/operations` | `modeler-api`, `modeler-shell`, `modeler-diagram-js`, `modeler-operations` | npm                                                 |
| `modelers/<m>/packages/<p>`                                                    | `<m>-<p>`, e.g. `wardley-renderer`                                         | npm                                                 |
| `modelers/<m>/apps/vscode`                                                     | `<m>-vscode`                                                               | VS Code Marketplace, Open VSX                       |
| `modelers/<m>/apps/webapp`                                                     | `<m>-webapp`                                                               | its Netlify site                                    |
| `modelers/team-topologies`                                                     | `team-topologies`                                                          | its two npm packages, its extension and its web app |

for `<m>` in event-storming, context-maps, value-chain and c4; Wardley Maps lives in
`modelers/wardley-maps` and keeps its released components `wardley-<p>`, `wardley-vscode` and
`wardley-webapp`. Team Topologies stays in
lockstep: one component whose `extra-files` move every one of its packages, the plugin and the
marketplace entry to the same version, with its changelog in `modelers/team-topologies/CHANGELOG.md`.
Its operations package alone is a component of its own, `team-topologies-operations` (below).
Every other changelog stays in its package.

A web app is deployed only where the modeler has a `netlify.toml`: Value Chain, the board and Domain Storytelling have none, so their `-webapp` components publish nothing.

Business Model Canvas (`modelers/business-model-canvas`) **publishes nothing to npm**: every one of
its workspaces is `private`, so `release-plan.mjs` publishes none of its packages, which its web app,
VS Code extension and Orca plugin bundle from source. Its seven components still get a version, a
changelog and a tag on every release: `business-model-canvas-schema-model`, `-dsl`, `-renderer`,
`-ide-editor`, `-vscode` (Marketplace and Open VSX), `-webapp` (its Netlify site) and `-orca` (the catalog
for Orca, its `extra-files` move `orca-plugin.json`). Each starts with `initial-version` 0.1.0;
remove that key once the components have been released.

The board (`modelers/board`), a preview, **publishes its VS Code extension and three npm
packages**, `@miragon/board-schema-model`, `@miragon/board-renderer` and
`@miragon/board-operations`. It was
[held back](#a-modeler-that-is-held-back) through its first release, 0.1.0, which was tagged and
never published. The schema model and the renderer are on npm; the operations package starts at
0.1.0 and takes the [manual step](#the-first-release-of-a-new-npm-package) of every new npm package
for its first publish. The three are built by `npm run board build` (the schema model and the
operations package with tsup, the renderer with Vite in lib mode, with the
four libraries it shares with a host, `yjs`, `react`, `react-dom` and `@xyflow/react`, as ranged
peers). Every other workspace of the board is `private`, and its web app and VS Code extension
bundle its packages, the public schema model and renderer included, and the other modelers'
renderers, from source; no app bundles the operations package. Its nine components get a version, a
changelog and a tag on every release: `board-schema-model` (npm), `-operations` (npm), `-renderer`
(npm), `-files`, `-host`, `-editors`, `-ide-editor`,
`-vscode` (Marketplace and Open VSX) and `-webapp` (nothing: the board has no Netlify site). It has
no Orca plugin. Each starts with `initial-version` 0.1.0; remove that key once the components have
been released.

Domain Storytelling (`modelers/domain-storytelling`, GPL-3.0-or-later) is
[held back](#a-modeler-that-is-held-back), and **publishes nothing to npm** even once the hold
ends: every one of its workspaces is `private`, because a package that depends on a GitHub archive
(egon-core) must not be published, and its web app and VS Code extension bundle its packages from
source. Its five components get a version, a changelog and a tag on every release:
`domain-storytelling-schema-model`, `-renderer`, `-ide-editor`, `-vscode` (Marketplace and Open VSX,
once the hold ends) and `-webapp` (nothing: it has no Netlify site). It has no Orca plugin. Each
starts with `initial-version` 0.1.0; remove that key once the components have been released.

`@miragon/modeler-operations` (`packages/operations`), the kit every operations package builds on,
publishes to npm, ESM only. Its component `modeler-operations` starts with `initial-version` 0.1.0,
and its first publish takes the [manual step](#the-first-release-of-a-new-npm-package) of every new
npm package; remove that key once 0.1.0 has been released.

`@miragon/context-maps-operations` (`modelers/context-maps/packages/operations`), Context Maps' engine
and reading, publishes to npm, ESM only like the kit. Its component `context-maps-operations` starts
the same way, with `initial-version` 0.1.0 and the manual step for its first publish.
`@miragon/value-chain-operations` (`modelers/value-chain/packages/operations`), Value Chain's, does
as well, as the component `value-chain-operations`.

`@miragon/team-topologies-operations` (`modelers/team-topologies/packages/operations`), Team
Topologies', starts the same way as the component `team-topologies-operations`, inside the folder of
the modeler's one component: a commit that touches only its files releases it alone. The other way
round takes a pin. release-please knows no workspace `@miragon/team-topologies-schema-model`, only
the modeler's `@miragon/team-topologies-modeler-workspace`, so a new schema model alone would leave
the published package on the old one. The package therefore names that workspace as a
`devDependency`, which nothing in it imports (`knip.ts` lets it pass): the `node-workspace` plugin
counts it as a dependent, and every release of the modeler releases it too. Its pins on the schema
model are `extra-files` entries of `modelers/team-topologies`. Its first release differs from that of
the packages before it in one point: 0.1.0 pins a schema model that the same run publishes. So the
run is approved first, and 0.1.0 is published [by hand](#the-first-release-of-a-new-npm-package) once
that schema model is on npm.

A component that was never released stands at 0.0.0 in `.release-please-manifest.json` and needs an
`initial-version`: without one release-please proposes 1.0.0 for its first release.
[`test/release-config.test.ts`](../test/release-config.test.ts) fails for a component at 0.0.0 that
names none.

- **The squash title decides.** A pull request lands as one commit whose message is its title and
  description; the title's type decides the bump (`feat` minor, `fix` patch, before 1.0 a breaking
  change is a minor). A commit counts for every component whose files it touches.
  `BEGIN_COMMIT_OVERRIDE … END_COMMIT_OVERRIDE` in the description replaces the commit message;
  the [`Release notes`](../.github/workflows/release-notes.yml) check makes sure every breaking
  change reaches the changelog.
- **Dependents release with their dependencies.** The `node-workspace` plugin bumps every component
  that depends on a released one (a patch, with a "Dependencies" note), so a fix in modeler-shell
  releases every extension and web app that bundles it.
- **Pins and the lockfile.** The plugin moves a component's pins in other components'
  `package.json`. Everything else is an `extra-files` entry of the pinned component: the pins in
  workspaces that are no component (each `e2e`, team-topologies' lockstep packages, the
  modeler-kit template) and every version and pin in the root `package-lock.json`, because the
  plugin leaves the lockfile alone once any `extra-files` entry points into it. The release-config
  drift test ([`test/release-config.test.ts`](../test/release-config.test.ts)) fails when one is
  missing or stale.

### `BEGIN_COMMIT_OVERRIDE`

The PR body becomes the squash commit's body, but GitHub appends a `Co-authored-by:` block after it
whenever a commit has a co-author, so a `Release-As:` footer at the end of the body is no footer
any more. release-please also takes **one** breaking note per commit message. To set a version, or
to contribute more than one changelog entry or breaking change, end the PR body with an override
block:

- one conventional-commit message per changelog entry, separated by blank lines; the first is the
  pull request's title with its number;
- every breaking change in a message of its own, its `BREAKING CHANGE:` text starting on the
  footer's own line;
- no `!` in a header inside the block (it starts no new message, and the footer before it is lost);
- the markers nowhere else in the body: release-please reads from the first `BEGIN_COMMIT_OVERRIDE`
  on. A `Release-As:` footer inside the block is honoured.

```text
BEGIN_COMMIT_OVERRIDE
feat(team-topologies): explain the notation in the legend and implement modeler-api 1.2 (#129)

BREAKING CHANGE: parseDocument and documentIdProblems refuse ids that
name a built-in property of JavaScript objects (constructor, toString,
__proto__, hasOwnProperty, valueOf, ...).

feat(team-topologies): refuse an interaction without position or size from version 2 on

BREAKING CHANGE: parseDocument refuses a version 2 or 3 document with
an interaction that has no position or size instead of dropping that
interaction.
END_COMMIT_OVERRIDE
```

release-please reads the merged pull request's body on every run, so a block can be added or fixed
after the merge, until the release pull request is merged.
`npm run check:release-notes -- <number>` runs release-please's parser on a pull request and names
every breaking change that would be lost. The parser comes from the root's `release-please`
devDependency, which must match the version the Release workflow's action bundles;
[`test/release-notes/parser-version.test.ts`](../test/release-notes/parser-version.test.ts) fails when
they drift.

### Deprecations

Every new `@deprecated` gets an issue that names its target version as a number, as
[#184](https://github.com/Miragon/modeler-suite/issues/184) does: the release that removes it, or
the package's first breaking release ([#183](https://github.com/Miragon/modeler-suite/issues/183)).
"The next minor" is no target: [#88](https://github.com/Miragon/modeler-suite/issues/88) and
[#161](https://github.com/Miragon/modeler-suite/issues/161) named it, and the minor shipped without
the removal both times. The pull request that adds the deprecation files the issue, with the
modeler's label (`modeler: wardley`, …).

## Publishing

[`release-please.yml`](../.github/workflows/release-please.yml) runs on every push to `main`. When a
release pull request is merged, it tags each released component, creates its GitHub release and
publishes exactly what released (`.github/scripts/release-plan.mjs`: every public workspace, every
extension, every Orca plugin and every web app with a Netlify site at or below a released component's path, but nothing of a
[modeler that is held back](#a-modeler-that-is-held-back)):

Every target takes the same three steps. A **build** job without an environment builds and checks
it; then each **publish** job, which needs every build job, waits for its environment's approval,
so the environments `npm`, `vscode-marketplace`, `orca` and `netlify` ask at the same moment and one "Review
deployments" approves all of them. If one build fails, nothing is published; re-running the failed
jobs builds again and then publishes.

- **npm**: `build / npm (<package>)` builds the package (`publint` for the shared packages) and
  packs it with `npm pack`; `publish / npm (<package>)` publishes that very tarball in the
  environment `npm`, with OIDC trusted publishing and provenance, on Node 24 (npm 11.5.1 or
  later). A version already on the registry is skipped; a package that was never published fails
  with a hint (publish it once by hand, then attach the trusted publisher), and so does an E404 of
  `npm publish` (the trusted publisher is missing, does not match or has expired). The exit status of
  `npm publish` is the verdict; the registry can take minutes to list an accepted version.
- **VS Code**: `build / vscode (<extension>)` builds and packs the VSIX and smoke-tests that very
  VSIX in the newest stable VS Code; `publish / vscode-marketplace (<extension>)` and
  `publish / open-vsx (<extension>)` upload it in the environment `vscode-marketplace` with
  `vsce publish --oidc` or `ovsx publish --trusted-publishing` (trusted publishing on both, no
  token), both with `--skip-duplicate`, so a re-run passes a marketplace that has the version
  already.
- **Orca**: `build / orca (<plugin>)` builds the plugin folder (a workspace with an
  `orca-plugin.json` and its own release-please component `<modeler>-orca`, which also bumps the
  manifest's version; Team Topologies releases its plugin in lockstep with the modeler's
  component), smoke-tests exactly that folder in the newest Orca (`ORCA_SMOKE_PLUGIN`) and uploads
  it with its release tag and changelog section (`release.json`) as the artifact
  `orca-plugin-<id>`. `publish / orca`, in the environment `orca`, hands all of them at once to
  the action `publish-plugin` of [Miragon/orca-plugin-kit](https://github.com/Miragon/orca-plugin-kit),
  which publishes into [Miragon/orca-plugins](https://github.com/Miragon/orca-plugins), the one
  catalog of every Miragon modeler for Orca. The action runs with the release-please app's
  token (`RELEASE_PLEASE_APP_CLIENT_ID`, `RELEASE_PLEASE_APP_PRIVATE_KEY`, scoped to that
  repository). It opens a pull request with the plugin folders and then one with their catalog
  entries (`orca plugin release-entry`), and squash-merges each once that repository's `validate`
  passes, so a release is one catalog change and one tag there. A failed publish closes its pull
  request; re-running `publish / orca` retries and skips the plugin folders when they are on main
  of miragon/orca-plugins already. A publish from another source repository is not serialized
  with this one (concurrency groups are per repository): a pull request that conflicts fails, and
  a re-run starts from the new main. No build output lands in this repository: Orca installs the
  files of the pinned commit in miragon/orca-plugins.

- **Confluence (Forge)**: `build / forge` builds the app in `extensions/confluence` with every notation, loads its functions in Node and runs the harness spec, and uploads `static/` and `src/generated/` as the artifact `forge-app`; `publish / forge` deploys that build to Forge's production environment in the environment `atlassian`. Both run only while the repository variable `PUBLISH_CONFLUENCE` is `'true'`, the build also in the dry run. See [The Confluence app on Atlassian Forge](#the-confluence-app-on-atlassian-forge).
- **Web apps**: `build / webapp (<modeler>)` builds the web app and runs its `check:build`; `publish / webapp (<modeler>)`, in the environment `netlify`, deploys that build to the production of the modeler's site, with the release tag as the deploy's message. See [Web apps on Netlify](#web-apps-on-netlify).

A release runs from `main` only. Started by hand with `dry_run`, on any branch, the workflow runs
every build job for every package, extension, plugin and web app and publishes nothing.

### A modeler that is held back

A modeler can be on `main` before it is public. `HELD_BACK` in
[`release-plan.mjs`](../.github/scripts/release-plan.mjs) names such a modeler by its folder. Today
it names `domain-storytelling`; the board was the first, from its merge until the pull request that made it public. A release still gives a held modeler's components their versions, changelogs,
tags and GitHub releases, and the plan lists nothing of it: no package for npm, no extension for
the VS Code Marketplace and Open VSX, no plugin for the Orca catalog, no web app for Netlify. Its VSIX is not even built,
so no artifact of that run carries it. Only the dry run lists a held modeler, to build and
smoke-test it like every other; its VSIX is then an artifact of that run for seven days. What the
plan does not decide stays out as well: a page under `docs/modelers/`, an entry
of the extension pack and a plugin of the Claude marketplace.
[`test/release-workflow.test.ts`](../test/release-workflow.test.ts) runs the plan and fails when a
held modeler has one of the three. A held modeler with a `netlify.toml` still gets previews in pull requests.

The hold ends with a deliberate edit and in no other way: the pull request that makes the modeler
public takes it off `HELD_BACK` and off the list of the same name in that test. The edit alone
publishes nothing. Each of the modeler's components is published with its own next release, at the
version it has reached by then, because the versions tagged while the modeler was held were never
published. So that pull request is best a `feat` or `fix` that also touches what is to go out, for
the board its extension. On Open VSX the first publish is the
[manual step](#trusted-publishing-on-the-vs-code-marketplace-and-open-vsx) of every new extension.

### Domain Storytelling replaces the Egon.io extension

The Domain Storytelling extension (`miragon-gmbh.domain-storytelling-modeler`) takes the place of
Miragon's published extension Egon.io (`miragon-gmbh.egon-vscode-extension`, from
[Miragon/egon.io](https://github.com/Miragon/egon.io)): both open `*.egn` by default. Once the owner
ends the hold, in this order:

1. Take the modeler off `HELD_BACK` as above, and wait until the extension is on the VS Code
   Marketplace and on Open VSX. A pack entry for an extension that does not exist there breaks
   installing the pack.
2. In a second pull request, swap the old extension for the new one in
   `extensions/modeler-collection`: the entry `miragon-gmbh.egon-vscode-extension` of
   `extensionPack`, the walkthrough step `egon` with its title, its tutorial link
   (`openWalkthrough` with the new id) and its text `media/egon.md`, and the row of the pack's README.
   Take `domain-storytelling` off `PENDING_FIRST_PUBLISH` in
   [`test/modeler-collection.test.ts`](../test/modeler-collection.test.ts), which then asks for both.
   Update "Miragon's BPMN and Domain Storytelling modelers" in
   [Getting started](getting-started.md) too. The update installs the new extension for everyone who has
   the pack, and does not remove the old one.
3. Deprecate the old extension in favour of the new one. On the VS Code Marketplace, the
   [publisher management page](https://marketplace.visualstudio.com/manage) takes a replacement
   extension and a message, without a new version: VS Code then marks the old extension and offers
   **Migrate**, but uninstalls nothing by itself. On Open VSX it is a pull request to
   [EclipseFdn/publish-extensions](https://github.com/EclipseFdn/publish-extensions/tree/master/extension-control)
   that adds the old id under `deprecated` in `extension-control/extensions.json`, with
   `disallowInstall` and the new `extension` (`id`, `displayName`).

Until a user uninstalls the old extension, VS Code has two default editors for `*.egn`: it opens one,
asks once which to keep, and the new extension's README says what to do. What users of the old one
lose is in the modeler's
[AGENTS.md](../modelers/domain-storytelling/AGENTS.md#the-vs-code-extension-replaces-egonio): decide
on it before step 1.

### The first release of a new npm package

Trusted publishing can only be bound to a package that already exists, so the first `npm publish`
of a new name fails with E404. And npm keeps a new binding only if it publishes within 2 days of
its creation: a trusted publisher that has not published by then expires, still shows in
`npm trust list`, and the next publish through it fails with E404 as well
([npm's docs](https://docs.npmjs.com/trusted-publishers/), "Trusted publisher configuration
expiry"). A re-run that skips a version already on npm does not count. This is how
`@miragon/modeler-api@1.0.0` and `@miragon/modeler-operations@0.1.0` were bootstrapped:

1. Merge the package's first release PR as usual. The tag is created, the publish job fails.
2. A maintainer with publish rights to `@miragon` publishes that version once from a clean
   checkout of the tag: `npm ci && npm run build -w <path> && npm publish -w <path>`, in a terminal
   (npm aborts the web 2FA with EOTP in a non-interactive shell). A modeler's package builds on the
   shared ones and on its schema model: there the build is
   `npm run build:shared && npm run <modeler> build`.
3. Re-run the failed publish job. It skips with "already published".
4. Bind the trusted publisher when the package's next release is due, and merge that release
   within 2 days:
   `npm trust github @miragon/<name> --repo Miragon/modeler-suite --file release-please.yml --env npm --allow-publish`.
   Its publish validates the binding; later releases publish without a token.

A binding that expired is deleted and made anew: `npm trust list @miragon/<name>` names its id,
`npm trust revoke @miragon/<name> --id=<id>` deletes it, then step 4 again. This is what
`@miragon/board-schema-model` needed: published by hand on 2026-11-17, its binding never
published until the release of 0.3.0 on 2026-12-20, which failed with E404 until the binding was
made anew and the job re-run.

Packages published before the suite existed were bound for their old repository and need the
binding of step 4 for `Miragon/modeler-suite` before their first release from here.

### Trusted publishing on the VS Code Marketplace and Open VSX

Both marketplaces trade the job's GitHub OIDC token (`id-token: write`) for a short-lived
publishing token, so the workflow stores no token for either.

The **VS Code Marketplace** (`vsce publish --oidc`, vsce 4.1.0 or later) needs one Trusted
Publishing policy on the publisher `miragon-gmbh` (publisher management page → Trusted Publishing →
Create), which covers every extension of the publisher:

| Field            | Value                |
| ---------------- | -------------------- |
| Repository owner | `Miragon`            |
| Repository       | `modeler-suite`      |
| Workflow         | `release-please.yml` |
| Environment      | `vscode-marketplace` |

The policy belongs to the publisher, so a new extension of `miragon-gmbh` publishes with it from
its first release.

**Open VSX** (`ovsx publish --trusted-publishing`, ovsx 1.3.0 or later) registers a trusted
publisher per extension: as a namespace owner of `miragon-gmbh`, Settings → Trusted Publishers
(`https://open-vsx.org/user-settings/trusted-publishers`), namespace `miragon-gmbh`, the extension,
provider GitHub Actions, with the same four values (organization `Miragon`, repository
`modeler-suite`, workflow filename `release-please.yml`, environment `vscode-marketplace`). A
registration cannot be edited, only deleted and created again. Like npm, it binds only to an
extension that exists, so the first release of a new extension needs one manual step:

1. Merge the extension's first release PR. `publish / open-vsx (<extension>)` fails.
2. A namespace owner downloads the artifact `vsix-<extension>` of that run and publishes it once
   with an Open VSX access token: `npx --yes --ignore-scripts ovsx@1.3.0 publish --packagePath <file>.vsix -p <token>`.
3. Register the trusted publisher for the extension as above.
4. Re-run the failed publish job. It passes with `--skip-duplicate`; later releases publish without
   a token.

### The Confluence app on Atlassian Forge

The Confluence app Miragon Modelers ([`extensions/confluence`](../extensions/confluence/README.md)) is one Forge app that bundles `@miragon/modeler-confluence`, the shared packages and the `apps/confluence` of every notation in `notation-apps.mjs`, with their IDE editors and packages. Its components (`confluence-app` for the app itself, `modeler-confluence` and `<modeler>-confluence`, Team Topologies' in lockstep with its modeler) are private and publish nothing to npm. The plan's output `forge` is `true` when a release holds the app, a shared package or one of those components of a notation the app carries, and in the dry run.

`build / forge` and `publish / forge` run only while the repository variable `PUBLISH_CONFLUENCE` is `'true'`, as other Miragon repositories gate a publish behind a variable; `build / forge` also runs in the dry run and for `approve_major_version`. Until then a release neither builds nor deploys the app, so a red build of it holds up no other target's publish.

The environment `atlassian` holds two secrets (it has required reviewers, like `npm` and `orca`): `FORGE_EMAIL` and `FORGE_API_TOKEN`, the address and a scoped API token of a Miragon service account that is a contributor to the app in Miragon's developer space. Rotate the token before it expires; Forge CLI reads both from the environment.

A change of the manifest's scopes or permissions is a Forge major version: every installation keeps the old version until its site admin accepts the new one, while a minor version reaches every installation on its own. The release never approves a major: `forge deploy` fails, and the job's error asks for a run of the Release workflow started by hand on `main` with `approve_major_version`, which builds the app from that commit and deploys it with `--approve MAJOR_VERSION_RULE`.

No workflow deploys to Forge's development or staging environment: to try a change in a real Confluence before a release, deploy it by hand to a developer site ([the app's README](../extensions/confluence/README.md#deploy-to-a-developer-site)).

Registering the production app in Miragon's developer space (its app id replaces the developer app's in `manifest.yml`), the service account and its token, the Atlassian Marketplace listing, its pricing and the security questionnaire are no workflow's.

## Web apps on Netlify

`modelers/<m>/netlify.toml` marks a web app that is deployed. Netlify builds none of them itself: the file's `ignore = "exit 0"` skips its production builds and its deploy previews. The workflows deploy the build they have checked, with [`deploy-webapp.sh`](../.github/scripts/deploy-webapp.sh) and a pinned Netlify CLI.

| Event                             | Web apps                                                                          |
| --------------------------------- | --------------------------------------------------------------------------------- |
| pull request that changes one     | a preview of each, listed in one comment                                          |
| push to `main`                    | nothing                                                                           |
| release pull request merged       | those of the released components go live, with the same approval as every publish |
| Release workflow with a tag given | that one web app goes live again                                                  |

### Previews

A pull request previews a web app when it changes the modeler's own folder (but its prose and its operations package), or `packages/api`, `packages/shell` or `packages/diagram-js`, which preview all of them. CI, the docs and the root's files, the lockfile included, preview nothing. The release pull request previews every modeler it touches.

A preview lives at `https://pr-<number>--<site>.netlify.app`. One comment lists them and is updated on every push. A preview that fails to deploy is named there and fails no check. Pull requests from Dependabot and from forks have no token and get no preview.

### Roll back or deploy again

Start the Release workflow on `main` with the release tag of the web app. It builds the tagged commit, asks for the approval of `netlify` and releases nothing:

```bash
gh workflow run release-please.yml -f redeploy_webapp=wardley-webapp-v0.18.0
```

Team Topologies is one component, so its tag is `team-topologies-v<version>`. When only the deploy itself failed, re-running the failed job is enough.

### Setup

- The secret `NETLIFY_AUTH_TOKEN` (of the organisation) holds a Netlify access token.
- The environment `netlify` has the reviewers and the branch rule (`main`) of `npm`.
- One repository variable per site holds its id: `NETLIFY_SITE_ID_<MODELER>`, e.g. `NETLIFY_SITE_ID_WARDLEY_MAPS`.
- A new web app needs a Netlify site, its variable and a `netlify.toml` like the other modelers'.
- No site sends the notification _Deploy preview link as GitHub PR comment_ (Site configuration → Notifications): Netlify would comment on every build it skips.

Site settings (Site configuration → Build & deploy):

| Setting           | Value                                             |
| ----------------- | ------------------------------------------------- |
| Repository        | `Miragon/modeler-suite`, production branch `main` |
| Base directory    | empty (the repository root)                       |
| Package directory | `modelers/<m>`                                    |
| Build command     | empty (from `netlify.toml`)                       |
| Publish directory | empty (from `netlify.toml`)                       |

## Other workflows

- [`pr-title.yml`](../.github/workflows/pr-title.yml) (`validate-pr-title`): the title is a
  Conventional Commit. The suite squashes with the PR title, so no commit message of a pull request
  lands on `main`.
- [`codeql.yml`](../.github/workflows/codeql.yml): JavaScript and TypeScript, on pull requests that
  change more than prose, on `main` and weekly.
- [`dependabot.yml`](../.github/dependabot.yml): npm weekly (minor and patch grouped, runtime and
  dev dependencies in separate pull requests, the suite's `@miragon/*` workspaces ignored), GitHub
  Actions monthly. A runtime bump is committed as `fix(deps)`, so release-please cuts a patch
  release of every package whose `dependencies` it changed; a dev bump stays `chore(deps-dev)` and
  is not released. Runtime and dev dependencies come apart because a group commit is `fix` as soon
  as it holds one runtime bump, which would release every package whose dev dependencies it moved. Both entries also cover the new-modeler
  template (its `package.json` files, workflows and composite action), so a group pull request moves
  the suite and the template together. An npm major gets one pull request per dependency
  (`npm-major`, `group-by: dependency-name`): it moves that dependency in the suite and in the
  template at once, because the template's Node-range drift test fails a template pin that runs
  ahead of every version the suite installs. Dependabot still opens a pull request per directory
  for a dependency whose directories cannot take the same version. A major is never auto-merged:
  the update type of a group pull request is its highest one, so a maintainer decides each major.
  The docs site (`docs/`) has an entry of its own, because it is an npm project with its own
  lockfile and its `@miragon/docs-starter` must not fall under the `@miragon/*` ignore: the same
  schedule and groups, with mermaid majors held back for the peer range of `@miragon/docs-starter`.
  [`dependabot-automerge-eligibility.yml`](../.github/workflows/dependabot-automerge-eligibility.yml)
  labels npm patch and minor updates `auto-merge`, and
  [`dependabot-automerge.yml`](../.github/workflows/dependabot-automerge.yml) merges them once green
  and once auto-merge is enabled for the repository. It enables auto-merge with a token of the
  release-please app: GitHub merges in the name of whoever enabled it, and a merge made with
  `GITHUB_TOKEN` starts no workflow on `main` (no `ci-ok`, no CodeQL, no release-please). The token
  gets `contents` and `pull-requests` only and is used for labelled npm updates only: GitHub merges
  a change to `.github/workflows` only for a token with the `workflows` permission, so GitHub
  Actions updates are merged by hand, and so is any ecosystem added to `dependabot.yml` until the
  eligibility workflow names it. The work is split because a run Dependabot starts on
  `pull_request` gets only Dependabot secrets: the eligibility workflow decides there with
  `GITHUB_TOKEN`, and the merge workflow runs on its `workflow_run`, which runs from `main` with the
  Actions secrets, so it must never check out or run code of the pull request. Neither needs an
  Actions policy: GitHub's default block from 2 December 2026 covers `pull_request_target` only.
