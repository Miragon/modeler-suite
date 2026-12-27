---
description: "How a modeler of the suite is built to the architecture rules: what goes where, in which order, and how each step is checked."
---

# Playbook: a modeler to the rules

This is the briefing for building a modeler to the [architecture rules](./rules.md), in production and test code: a new one (the `new-modeler` template starts in this shape) or a large change to one that exists. Every modeler of the suite meets the rules since [#728](https://github.com/Miragon/modeler-suite/issues/728); Event Storming's [CLAUDE.md](../../modelers/event-storming/CLAUDE.md#architecture) is the reference for every step.

## Before you start

- Read the modeler's `CLAUDE.md` and [rules.md](./rules.md).
- `npm run build:shared`, `npm run <modeler> build`, then make sure `lint`, `depcruise`, `test` and `test:browser` of the modeler and `npm run test:plugin` are green before the first change.

## The steps

Each step is one commit, `refactor(<modeler>): …`, signed. A step that breaks a published export marks it (`refactor(<modeler>)!:` with a `BREAKING CHANGE:` footer); one that only adds an export is a `feat`.

1. **Schema model.** Close the data (C6: `readonly` fields, `readonly T[]`). Put a model class around it (`Board.of(document)` in Event Storming) and move into it every function that takes the data first, from the schema model and from a transforms package (C4); `with…` methods return a new instance, `document` hands the data on. A transforms package that holds nothing else goes, with its release component. A mutable helper behind an interface (a collector of names) becomes a small class with `#private` state.
2. **Format and descriptor.** Give the format package (the DSL, or the schema model where the notation has none) a `src/notation/` folder and a `./notation` export with the notation's `NotationDescriptor`: the merge (from `renderer/src/collaborative/`), the example and `withExampleInserted` (from `apps/ide-editor`), `newModelText`, the findings with codes, severity and, where known, their range, the outline (from `apps/confluence`) and the themes the canvas draws in. Its unit tests run `registerNotationConformance` and `registerMergeConformance`. The renderer and every app read the descriptor; no app keeps a copy of the example. Add the new pins to `release-please-config.json` (`test/release-config.test.ts` names the missing ones).
3. **Renderer.** Build on `@miragon/modeler-diagram-js` for what every diagram-js modeler shares (the edit lock, the property command, the palette toolbar and tooltip, the key scope, the contract's plumbing). Name its layers with `layered` in the modeler's `.dependency-cruiser.cjs`, inner first, every folder in one (F3). Move what breaks a layer, rather than letting a lower folder import a higher one: in Event Storming the element factory left `model` for `elements`, and the viewers left the root of `src` for `viewer`, so the root holds only `index.ts`. Rewrite every import of another folder's file to its `index.ts` (F1), naming each export there (C8). Then go through every class: state on module level becomes an instance (`IdSequence`, `LazyCanvasContext`), open fields close (C2), functions over one type become its methods (C4), the generic property command becomes private and each intent a method of the modeling (C3).
4. **Apps.** The web app runs on the shell's `startWebModeler` around a `WebCanvas`; the extension's diagnostics are the shell's `NotationDiagnostics` on the descriptor; `confluence/src/notation.ts` reads the descriptor; the IDE editor sets up what its hosts need itself (Event Storming's Zod setup for the webview's CSP), so no host imports one of its files but its main entry and `./esbuild` (S3). Nothing reaches into another workspace's `src` (S4): give the workspace an `exports` entry and import it by name.
5. **Owners (C11).** Go through every file of `src`: each free function becomes a method of the class that does the work, `#private` or `static` when it needs no state, and never in a class of static members alone, private ones included (`encapsulation/no-static-only-class`); a type guard becomes a static method of its type (`Sticky.is`); a helper that several classes of a folder share becomes a named class there, never a `utils` module (C7). Only what an entry offers, React components and hooks stay free. Move whole statements, so behaviour stays as it was; a published function that moves is a breaking change, marked.
6. **Tests.** Unit tests move with their units and use them through their public API; a test that checks what a service writes runs the real service on a recording command stack. Each test is named after the file it tests, one unit and one browser test per file (T1): rename a test, merge two of one file, and put the cases of an entry into the entry's test. e2e specs use the page objects and fixtures of `@miragon/modeler-shell/testing` and the config of `tooling/playwright.mjs`; what is left in `e2e/` is the modeler's own.

## Checks

After each step, from the repository root:

```sh
npm run <modeler> lint && npm run <modeler> depcruise && npm run <modeler> test
npm run <modeler> test:browser
npm run test:plugin
```

At the end also `npm run <modeler> test:e2e`, `build`, `build:webapp`, `build:vscode`, `package:vscode` and, for a change under `packages/` or `example/`, the board's unit and browser tests (the board bundles every renderer). Never run `test:vscode` on a Mac: `test:vscode:docker`.

## Lessons

- Run `npm run test:plugin` before every commit, not only the modeler's checks: the release config, the guard tests' probes and the encapsulation scans live there.
- Run Prettier from the repository root (`npx prettier --write <files>`), never inside a modeler: only the root's `.prettierignore` keeps CHANGELOGs, vendored token files and generated manifests out.
- The pre-commit hook lints every modeler whose files are staged, and all of them when `tooling/` or `test/` changes. It lints the working tree, so commit with no unfinished change in it; batch changes to `tooling/` into few commits.
- After a change in `packages/`, run `npm run build:shared` before the modeler's checks: the modelers read the shared packages from `dist`.
- A Vite or esbuild alias for a package name also catches its subpaths: put the alias of `@miragon/<x>/notation` before the one of `@miragon/<x>`.

## What not to do

- Never raise a `grandfatheredCeilings` value or turn a rule off to get green: fix the code, or stop and report what blocks it.
- Never change a version or a `CHANGELOG.md`.
- Never rename a finding code, a plugin, a skill or an extension id.
- Keep the DSL round-trip lossless and the JSON serialization deterministic.
