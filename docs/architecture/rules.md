---
description: "The architecture rules of the Miragon modeler suite: how packages, folders, classes and modules depend on each other, and which tool holds each rule."
---

# Architecture rules

Every rule here has a tool that checks it and a test that proves the tool still catches it. Every root of the suite meets every rule: a new break fails lint, dependency-cruiser or `npm run test:plugin`. There is no list of known breaks; fix the code, or change the rule with its guard test in the same commit.

The model for all of it is [`@miragon/modeler-confluence`](../../packages/confluence/): value objects with a private constructor, ports for everything from outside, a class per use case, folders in layers that are reached through their `index.ts`.

## The package graph

```text
@miragon/modeler-api            the contract and its conformance kits; no dependencies
  ▲
@miragon/modeler-shell          the chrome; no runtime dependencies
  ▲
@miragon/modeler-diagram-js     what every diagram-js modeler shares; never the shell
  ▲
@miragon/modeler-confluence     Confluence for any notation

@miragon/modeler-operations     the kit of every operations package; knows no notation, no DOM
  ▲
  a modeler's operations package (below)

per modeler, inner first:
  schema-model    read-only data and the model class around it
  format          dsl | cml | transforms | layout | files; ./notation is the notation's descriptor
  operations      the notation's engine and reading, beside the format packages; no workspace imports it
  renderer        the notation on diagram-js (the board: on React Flow)
  apps            webapp, vscode, ide-editor, orca, confluence
  e2e             the Playwright specs
```

## Suite and packages

Checked by dependency-cruiser through the modeler preset in [`tooling/dependency-cruiser.cjs`](../../tooling/dependency-cruiser.cjs); [`test/suite-architecture.test.ts`](../../test/suite-architecture.test.ts) probes each rule and checks that every modeler's config carries it.

| Id  | Rule                                                                                                                                                                                                                                                                                                                                                      | dependency-cruiser                                                                                                                                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | Inside a modeler, a workspace imports only inner layers: schema model ← format ← renderer ← apps ← e2e.                                                                                                                                                                                                                                                   | `layer-schema-model-innermost`, `layer-format-below-renderer`, `layer-renderer-below-apps`, `layer-apps-below-e2e`                                                      |
| S2  | A host (the extension side of `apps/vscode`, `apps/confluence` but for its editor) takes what it knows of the notation from the format package's `./notation` entry, never from the renderer.                                                                                                                                                             | `hosts-read-notation-not-renderer`                                                                                                                                      |
| S3  | No app imports another app. The exceptions are the IDE editor, which the IDE hosts mount through its main entry and bundle with its `./esbuild` options, and an app library a modeler names in `modelerSuite.appLibraries` (the board's `apps/editors`, which bundles the other modelers' renderers), which its apps reach by its npm name.               | `no-app-imports-app`                                                                                                                                                    |
| S4  | A relative import stays in its workspace. Another workspace is reached by its npm name, through its `exports`. The presets in `tooling/` belong to no workspace and are reached by path.                                                                                                                                                                  | `no-relative-import-across-workspaces`                                                                                                                                  |
| S5  | `@miragon/modeler-diagram-js` takes only types from the contract and its peers, never the shell or a modeler. A renderer takes the kit, never the shell.                                                                                                                                                                                                  | the kit's own config, `packages-no-shell`                                                                                                                               |
| S6  | What held before still holds: the contract has no dependencies, the shell no runtime dependencies, the DOM-free packages stay DOM-free (P1) and take only types from the contract, but for a format package's `src/notation/`, which builds its descriptor on the contract's merge functions and `ModelOutline`; a package is used through its `exports`. | `no-dependencies` (api), the shell's config, `dom-free-*`                                                                                                               |
| S7  | `@miragon/modeler-operations` knows no notation and nothing of designIQ, draws nothing (no DOM library), and its root entry imports no Node builtin and never `./conformance`: only `./conformance` is Node's.                                                                                                                                            | the package's own config, `test/operations-boundaries.test.ts`                                                                                                          |
| S8  | A modeler's `packages/operations` imports nothing of designIQ; its `src` imports no Node builtin and never the kit's `./conformance`; and no other workspace of the modeler imports an operations package or the kit.                                                                                                                                     | `operations-no-designiq`, `operations-runs-anywhere`, `operations-src-without-conformance`, `operations-for-hosts-only`, probed by `test/operations-boundaries.test.ts` |

```ts
// S2, in apps/confluence/src/notation.ts
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation"; // ✓
import { EVENT_STORMING_THEMES } from "@miragon/event-storming-renderer"; // ✗ the renderer is a canvas

// S4
import { allocateId } from "../../../packages/dsl/src/ids.ts"; // ✗ leaves apps/webapp
import { allocateId } from "@miragon/event-storming-dsl"; // ✓
```

## Folders

Every `src` of a package or an app. F1, F2 and F4 come with the preset; a workspace names its layers (F3) with `layered` in its modeler's `.dependency-cruiser.cjs`. The shared packages write theirs by hand ([shell](../../packages/shell/.dependency-cruiser.cjs), [Confluence](../../packages/confluence/.dependency-cruiser.cjs), [api](../../packages/api/.dependency-cruiser.cjs), [diagram-js](../../packages/diagram-js/.dependency-cruiser.cjs), [operations](../../packages/operations/.dependency-cruiser.cjs)).

| Id  | Rule                                                                                                                                                                                      | dependency-cruiser                                   |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| F1  | Another folder of the same `src` is reached through its `index.ts` only, type imports included.                                                                                           | `folder-public-api`                                  |
| F2  | The graph of folders has no cycle, not only the graph of files.                                                                                                                           | `no-folder-cycle` (`scope: "folder"`), `no-circular` |
| F3  | A workspace names its folders in layers, inner first, every folder with code in one; a folder imports its own layer and inner ones. An `entryOnly` folder is reached from `src/index.ts`. | `layers-of-<workspace>`, `entry-only-of-<workspace>` |
| F4  | Production code imports no test, test support or module mock.                                                                                                                             | `test-code-only-in-tests`                            |

```js
// modelers/event-storming/.dependency-cruiser.cjs
const { layered, modelerDependencyCruiserConfig } = require("../../tooling/dependency-cruiser.cjs");

module.exports = modelerDependencyCruiserConfig(__dirname, {
  layers: [
    layered("packages/renderer", ["model", "draw", ["palette", "keyboard"], "collaborative"], {
      entryOnly: ["collaborative"],
    }),
  ],
});
```

The usual layers per kind of workspace:

| Workspace     | Layers, inner first                                                                    |
| ------------- | -------------------------------------------------------------------------------------- |
| schema model  | flat, or `model` ← what reads it                                                       |
| DSL           | `syntax` (lexer, parser, writer) ← `semantic` ← `edit` ← `notation`                    |
| operations    | `reading` ← `engine`                                                                   |
| renderer      | `model` (DI types, shared core) ← `draw` ← the features ← `collaborative` (entry only) |
| `apps/vscode` | `extension` and `webview` side by side, neither imports the other                      |
| `apps/webapp` | flat: `main.ts` calls the shell's `startWebModeler`                                    |
| `e2e`         | `support` ← the specs                                                                  |

## Classes and modules

C1, C2, C7 and C8 are rules of the Oxlint plugin [`tooling/oxlint-plugin-encapsulation.mjs`](../../tooling/oxlint-plugin-encapsulation.mjs), on in every modeler's and shared package's lint for sources and test support alike (a test file itself may keep its fixtures in module-level variables; a module mock in `__mocks__` has the surface of the foreign module it stands for, its state and open fields included). C11 is a rule of the same plugin for `src` alone, what a workspace ships, since test code needs no classes; [`tooling/workspace-entries.mjs`](../../tooling/workspace-entries.mjs) gives it each workspace's entries. C4 to C6 are scans in [`test/encapsulation.test.ts`](../../test/encapsulation.test.ts). C9 is [knip](https://knip.dev)'s, configured in [`knip.ts`](../../knip.ts) and run by `npm run knip` in `lint:shared`: it reports a file, a dependency or an export nobody uses, and a dependency a workspace uses without declaring it; the exports of a published package's entries are its API and stay. C3 and C10 are review points.

| Id  | Rule                                                                                                                                                                                                                                                                        | Checked by                                                               |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| C1  | No mutable state on module level: no `let` or `var`, no `Map` or `Set` that is not typed `ReadonlyMap` / `ReadonlySet`. State belongs to an instance.                                                                                                                       | `encapsulation/no-module-state`                                          |
| C2  | No public mutable field, no public mutable collection, no exported mutable object or array.                                                                                                                                                                                 | `encapsulation/no-open-field`, `no-open-export`                          |
| C3  | Only the owner writes: no public mutation through `Record<string, unknown>`; a generic command is private and each intent a named method.                                                                                                                                   | review                                                                   |
| C4  | Behaviour lives with its data: three or more exported functions that take the same type of the suite first become methods of a class.                                                                                                                                       | scan                                                                     |
| C5  | An identity or invariant is checked once, where the value is made: a value object, not an `is…Id(string)` predicate.                                                                                                                                                        | scan                                                                     |
| C6  | A schema model's data is read-only (`readonly` fields, `readonly T[]`); a model class around it carries the behaviour.                                                                                                                                                      | scan                                                                     |
| C7  | No `util`, `utils`, `helper` or `helpers` module or folder.                                                                                                                                                                                                                 | `encapsulation/no-utility-module`                                        |
| C8  | No `export *`: an `index.ts` names each export.                                                                                                                                                                                                                             | `encapsulation/no-export-all`                                            |
| C9  | No export nobody uses.                                                                                                                                                                                                                                                      | `npm run knip`                                                           |
| C10 | Ask, then act belongs to the owner: a `has` and `add` on someone else's state becomes one method (`claimName`).                                                                                                                                                             | review                                                                   |
| C11 | Every function has an owner: on module level stands no `function`, no arrow function and no function expression, but a workspace's entries, React components and hooks. A class is no bag of static methods: it holds state, or its methods go to the class that uses them. | `encapsulation/function-has-owner`, `encapsulation/no-static-only-class` |

Open by design: plain immutable data at the edges (protocol messages, events, props, schema data) and, for C11, three kinds of free function:

- **A workspace's entries:** what an entry file exports, followed through its re-exports to the file that declares it (`mountShell`, `createCollaborativeModeler`, `parse…`, `serialize…`, `activate`), as long as C4 does not apply. An entry file is a target of the workspace's `package.json` (`exports`, `main`, `module`, `types`), led back from `dist` to `src`, or an app's entry a bundler or host loads by path: `src/main.ts`, `src/extension.ts`, `src/webview/main.ts` and the modules of `apps/confluence/src`.
- **React components and hooks:** a function with a capital first letter in a `.tsx` file, and `use…` anywhere.
- **A function a framework takes only as a free function,** behind `// oxlint-disable-next-line encapsulation/function-has-owner -- <why>`.

A stateless function over primitives is no exception: it is a `static` or `#private` method of the class that needs it, or a method of an instance its folder shares, whose constructor takes what the functions had in common (`new LineReader(text).next()`), never a `utils` module (C7) and never a class of static members alone, private ones included (`encapsulation/no-static-only-class`, which, unlike `unicorn/no-static-only-class`, also counts a `static #private` member; a class that must stay static for a reason outside the code, such as Playwright's in-page probes, says so in its directive). A type guard is a static method of its type (`Sticky.is(element)`), which has state of its own, or a method of the reader that needs it. A cache of loaded code may stay on module level, behind `// oxlint-disable-next-line encapsulation/no-module-state -- <why>`.

### Sizes

The sources of every root stay within complexity 25, depth 6, 100 lines per function, 500 lines per file (blank lines and comments not counted) and four parameters (`max-params`; more become one parameter object with `readonly` fields). A file over a limit that cannot be split sensibly keeps a ceiling of its own in its root's `oxlint.config.ts` (`grandfatheredCeilings`), at its size: it may only go down. Tests have no size limit; T1 keeps a big test with the file it tests.

### The shapes

**Value object** (C5), as [`ModelId`](../../packages/confluence/src/core/model-id.ts) does it: a private constructor, one `of` that checks, `equals` and `toString`.

```ts
export class StickyId {
  private constructor(private readonly value: string) {}

  static of(text: string): StickyId {
    if (!/^[a-z]+_[0-9a-z]{8}$/.test(text)) throw new Error(`not a sticky id: ${text}`);
    return new StickyId(text);
  }

  equals(other: StickyId) {
    return this.value === other.value;
  }

  toString() {
    return this.value;
  }
}
```

**Model class** (C4, C6): the data stays a read-only interface that files, Yjs and diagram-js read; the behaviour moves into a class around it. A change returns a new instance, `.document` hands the data on.

```ts
export class Board {
  private constructor(readonly document: EventStormingBoard) {}

  static of(document: EventStormingBoard) {
    return new Board(document);
  }

  sticky(id: string): BoardElement | undefined {
    return this.document.elements.find((element) => element.id === id);
  }

  withSticky(id: string, change: Partial<BoardElement>): Board {
    return new Board({ ...this.document, elements: this.document.elements.map(/* … */) });
  }
}
```

**Owner of a function** (C11): what was a free function next to a class is its method, `static` when it needs no state; a helper several classes of a folder share is a named class of its own.

```ts
export class StickyLayout {
  static is(element: BoardElement): element is Sticky {
    return STICKY_KINDS.has(element.type); // was `export function isSticky(element)`
  }

  #gap(columns: number) {
    return columns * GRID; // was `function gap(columns)` on module level
  }
}
```

**Closed state** (C1, C2, C3): the instance owns it, hands out read-only views and changes it through named methods.

```ts
export class PaletteTooltips {
  #count = 0; // was `let tooltipCount = 0` on module level

  nextId() {
    this.#count += 1;
    return `palette-tooltip-${this.#count}`;
  }
}
```

## The linter

Oxlint is the suite's one linter, as in Miragon's blueprints (Prettier formats). Three reasons decided it in #728: typescript-eslint accepts no TypeScript above 6.0, so ESLint held the suite back from TypeScript 7; Oxlint's type-aware rules run on `oxlint-tsgolint`, the checker of TypeScript 7; and a modeler lints in about a third of the time (Event Storming 1.4 s against ESLint's 4.6 s, Wardley Maps 1.6 s against 6.4 s, type-aware rules included). The encapsulation rules stayed an ESLint-shaped plugin, which Oxlint loads as a JS plugin (`jsPlugins`), and the three jsdoc rules Oxlint lacks are one rule of `tooling/oxlint-plugin-doc-comment.mjs`. The preset is `tooling/oxlint.mjs`; each root's `oxlint.config.ts` calls it, and its `lint` passes `--type-aware`, which only a root config may turn on.

## Tests

| Id  | Rule                                                                                                                                                                                                                                                                                                                                                                               | Checked by                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| T1  | Every test has its file: `foo.test.ts(x)` and `foo.browser.test.ts(x)` test a `foo.ts(x)` in their workspace's `src`, in any folder, or a script `foo.mjs` of the workspace (a build step, not a config), and a file has at most one unit and one browser test, which count as one test in two environments. A file needs no test where none makes sense or another one covers it. | [`test/test-mapping.test.ts`](../../test/test-mapping.test.ts) |

T1 leaves out what checks no file of its own: drift tests (`*.sync.test.ts`), the bindings of a conformance kit (`*.conformance.test.ts`, `conformance.browser.test.ts`), e2e specs (`e2e/`), smokes (`test-smoke/`) and the repository's checks in the root's `test/`. A case of an entry belongs to the entry's test.

- e2e specs hold only what their modeler alone knows; fixtures (`webview-test`, `orca-test`, `safari`, `code-editors`) and page objects come from `@miragon/modeler-shell/testing`, the Playwright config from `tooling/playwright.mjs`.
- A unit test uses its unit through its public API (the folder's `index.ts` or the class) and builds its data with the model classes, not with object literals.
- C1, C2, C7 and C8 hold for test support (`testing/`, `test/support/`, page objects) as for sources.
