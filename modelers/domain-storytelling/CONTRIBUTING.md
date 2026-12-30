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
(the modeler's [AGENTS.md](AGENTS.md#renderer-architecture-packagesrenderer) describes the API).
Where egon-core falls short of the contract or the shell, the wrapper works around it: today it
lets a click on the palette's Hand entry through egon-core's read-only lock
([egon-core#498](https://github.com/Miragon/egon-core/issues/498)) and gives what egon-core draws in
a fixed look the suite's
([egon-core#501](https://github.com/Miragon/egon-core/issues/501): the one stylesheet
`egon-core-look.interim.css` and two parts of `src/typography/`). One rule of that stylesheet draws
the number of the sentence a replay tells, white on white in egon-core
([egon-core#506](https://github.com/Miragon/egon-core/issues/506)). The wrapper also changes the story's title,
description and scope through an internal service of egon-core, which has no API for them
([egon-core#507](https://github.com/Miragon/egon-core/issues/507): `StoryPropertiesModeling` and
`UpdateStoryPropertiesHandler` in `src/story-properties/`); after an egon-core bump,
`story-properties.sync.browser.test.ts` tells whether that service and the scope's values are still
what they were. It reads an icon the user brings through another internal service
(`domainStoryIconSanitizer`, in `src/story-icons/`), which `StoryIconSet.sync.browser.test.ts` pins. Never write icons with egon-core's `loadIcons`: it
makes the set the host's own for every later story ([AGENTS.md](AGENTS.md#renderer-architecture-packagesrenderer)
says more). Each workaround
belongs in egon-core and has an issue there (the modeler's
[AGENTS.md](AGENTS.md#renderer-architecture-packagesrenderer) lists those egon-core 0.7.0 took
over): drop the workaround once a release fixes it, keeping the test that shows the fix
(the import after a copy, egon-core#394, stays in `client.browser.test.ts`). The wrapper also
replaces egon-core's version banner by a no-op. That is no workaround but a lasting choice: the
chrome is the shell's, which shows no banner of a notation.

None of the wrapper's modules may stop an event egon-core relies on: since 0.6.0 egon-core
ignores such a stop and reports it through `reportError` (its ADR ARC-10). A diagram-js listener
returns nothing unless it means to veto a question such as `canExecute` or
`directEditing.activate.allowed`. The browser tests' `mounts` record every report, and most suites
fail on one after each test.

`documentProblems` in the schema model is egon-core's own check (`checkStoryDocumentText` of
`egon-core/document`), so VS Code's Problems view explains every file that does not open. After an
egon-core bump, read its refusal reasons again (`StoryDocumentRefusalReason`): give a new reason a
code in `RefusalCode`, add a text for it to `REFUSED_TEXTS` and one at each new edge to
`TAKEN_EDGE_TEXTS` in `packages/renderer/test/browser/support/stories.ts`, and run the browser
tests.

It also warns of what the import repairs with a loss, which egon-core reports only for a dropped
connection, in the `warnings` of `importText`. The suite reads the import's rules for that itself
(`ImportLosses`, `StoryElements`, `SequenceNumbers`), and `problems.sync.browser.test.ts` compares
the warnings with what an import and its export really lost. Read the repairs in egon-core's ADR
DOC-2 again after a bump: a new one that loses something a user could see gets a code and elements in
`LOSSY_STORIES`.

## Icons

The catalogue of "Icons…" is `packages/schema-model/src/icons/`, copied from the filled style of
[Material Icons](https://github.com/marella/material-design-icons) (Apache-2.0). To add one:

1. Take an icon of `node_modules/@material-design-icons/svg/filled` made of filled shapes. egon-core
   paints an icon by its fill, so one drawn with lines becomes a blob.
2. Look whether egon.io has the same icon, and use its name then. Otherwise choose an English name,
   with a hyphen for each space.
3. Add it to `actor-icons.ts` or `work-object-icons.ts`: the name, the file's name as `material`, the
   words users may search for, and what the file has inside its `<svg>`, unchanged.
   `icon-catalogue.sync.test.ts` compares it with the package.

Never rename an icon or change its artwork later: stories hold the name, and egon-core shares
artwork by name. `STARTER_ICON_SET` is part of every new file's bytes, so a change of it changes
`example/buying-a-cinema-ticket.egn` too. After a bump of `@material-design-icons/svg`, write the
notices again (`npm run notices` in both apps).

## Tests

| Script                                                                         | What it runs                                                                                      |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `npm run domain-storytelling test`                                             | unit tests and the notation kit, with the drift tests `theme.sync`, `tokens.sync` and `menu.sync` |
| `npm run domain-storytelling test:browser`                                     | Chromium: the contract's kit (no skip), `documentProblems` against the import                     |
| `npm run domain-storytelling test:e2e`                                         | Playwright: the shell's kit, files, exports, Share and focus on both hosts                        |
| `npm run test:vscode:docker -w @miragon/domain-storytelling-modeler-workspace` | the packed extension in a real VS Code, in Docker                                                 |

## Licence

This folder is GPL-3.0-or-later because it bundles egon-core. Code from here never moves into the
suite's MIT packages, and the board does not carry this modeler.
