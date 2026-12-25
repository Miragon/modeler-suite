# Contributing to the Domain Storytelling Modeler

What holds for the whole suite (setup, scripts, commits, releases, the design system) is in the
suite's [CONTRIBUTING.md](../../CONTRIBUTING.md); this file adds what is special to Domain
Storytelling. Run every script from the repository root as `npm run domain-storytelling <script>`.

## Packages

| Workspace               | What                                                                             |
| ----------------------- | -------------------------------------------------------------------------------- |
| `packages/schema-model` | DOM-free: the `.egn` format, new and example stories, the findings of a bad file |
| `packages/renderer`     | egon-core's collaborative modeler, wrapped for the contract and the shell        |
| `apps/ide-editor`       | the editor the VS Code webview mounts                                            |
| `apps/vscode`           | the VS Code extension `miragon-gmbh.domain-storytelling-modeler`                 |
| `apps/webapp`           | the web app (dev server on port 5185)                                            |
| `e2e`                   | Playwright: the web app and the VS Code webview (port 5195), with the shell kit  |

Every workspace is `private` and exports its TypeScript source; the apps bundle it.

## egon-core

egon-core comes as the archive of a GitHub release, pinned by URL
([.claude/rules/package-json-fixed-versions.md](.claude/rules/package-json-fixed-versions.md)).
Never patch it here: a fix goes to [Miragon/egon-core](https://github.com/Miragon/egon-core) and
comes back with its next release.

## The renderer and its workarounds

The renderer is egon-core's own; `packages/renderer` only wraps it for the contract and the shell
(the modeler's [CLAUDE.md](CLAUDE.md#renderer-architecture-packagesrenderer) describes the API).
Where egon-core falls short of the contract or the shell, the wrapper works around it: it
fires diagram-js's import events, runs a host's zoom and fit through egon-core's
`keepOpenThrough`, and keeps egon-core's activity popup shut under the read-only lock. Each
belongs in egon-core and has an issue there ([egon-core#462](https://github.com/Miragon/egon-core/issues/462), [egon-core#463](https://github.com/Miragon/egon-core/issues/463), [egon-core#464](https://github.com/Miragon/egon-core/issues/464); the modeler's
[CLAUDE.md](CLAUDE.md#renderer-architecture-packagesrenderer) lists the others): drop the
workaround once a release fixes it, keeping the test that
shows the fix (the import after a copy, egon-core#394, stays in `client.browser.test.ts`). The
wrapper also replaces egon-core's version banner by a no-op. That is no workaround but a lasting
choice: the chrome is the shell's, which shows no banner of a notation.

None of the wrapper's modules may stop an event egon-core relies on: since 0.6.0 egon-core
ignores such a stop and reports it through `reportError` (its ADR ARC-10). A diagram-js listener
returns nothing unless it means to veto a question such as `canExecute` or
`directEditing.activate.allowed`. The browser tests' `mounts` record every report, and most suites
fail on one after each test.

`documentProblems` in the schema model checks what egon-core's import checks, so VS Code's Problems
view explains every file that does not open. After an egon-core bump, read its validator again
(`prepareStoryDocument` and what it calls: the parse, the repairs, the depth bounds), add a text
for every new refusal reason to `REFUSED_TEXTS` and one at each new edge to `TAKEN_EDGE_TEXTS` in
`packages/renderer/test/browser/support/stories.ts`, and run the browser tests.

## Tests

| Script                                                                         | What it runs                                                                  |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `npm run domain-storytelling test`                                             | unit tests, with the drift tests `theme.sync`, `tokens.sync` and `menu.sync`  |
| `npm run domain-storytelling test:browser`                                     | Chromium: the contract's kit (no skip), `documentProblems` against the import |
| `npm run domain-storytelling test:e2e`                                         | Playwright: the shell's kit, files, exports, Share and focus on both hosts    |
| `npm run test:vscode:docker -w @miragon/domain-storytelling-modeler-workspace` | the packed extension in a real VS Code, in Docker                             |

## Licence

This folder is GPL-3.0-or-later because it bundles egon-core. Code from here never moves into the
suite's MIT packages, and the board does not carry this modeler.
