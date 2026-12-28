# @miragon/modeler-operations

The kit every Miragon modeler's operations package builds on: the engine contract, op parsing,
addresses, geometry, ids and report words, the shapes a reading returns, and the engine
conformance kit with its toy engine.

An operations package gives a notation an engine: a text in, a list of operations applied, the
canonical text and a report out, with the same refusals, ids, placement and words in every
notation. This package holds what all of them share and knows no notation itself.

## Entries

- **`.`** runs anywhere: it imports no Node builtin and no DOM library. It holds the engine
  contract (`ModelEngine`, `EngineOutput`, `EngineRefusal`, `isEngineRefusal`), the catalog text
  and the dropped-fields count, op parsing (`parseOps` with an engine's `OpGrammar`), addresses,
  the geometry (`Rectangle`, `RectIndex`), the routes of diagram-js (`RectanglesRoute`,
  `croppedWaypoints`), ids, the
  canonical form, report words, and the reading kit: a model graph, a derived view, a finding and
  an outline.
- **`./conformance`** runs in Node only, since it asserts with `node:assert`. It holds the engine
  checks `CONFORMANCE` (K1 to K11, K13 to K15, K17 and K18; K12 and K16 are a host's), their
  binding (`KitSubject`, `KitReading`, `KitHost`, `directHost`), the helpers every engine's tests
  share (`KitRun` over a subject, `DirectEngineRun`, `refused`, `kitTimed`, `KIT_WORDS`) and the
  toy engine (`toy`, `toySubject`,
  `TOY_READING`).

`./conformance` names Node's types (`NodeJS.Platform`): a TypeScript project that imports it needs
`@types/node`. The root entry needs no Node types.

## ESM only

The package is published as ES modules only, with no CommonJS build: the routes call
[path-intersection](https://github.com/bpmn-io/path-intersection), which is ESM only. A CommonJS
caller loads the package with `require()` on Node 22.12 and later (`require(esm)`; 22.12 itself
still prints an experimental warning, 22.13 and later do not), or with `import()`. `engines.node`
is `>=22`: on Node 22.0 to 22.11 `require()` fails with `ERR_REQUIRE_ESM`, and `import()` works.

`zod` is a peer dependency: the op schemas the kit's types name are zod's. The kit imports zod's
types only, so the runtime needs none of it, but a consumer's type check does.

## Telling a refusal

Tell a refusal with `isEngineRefusal(error)`, never with `instanceof EngineRefusal`. Two copies of
the kit in one process (two versions in one install, or designIQ's own copy until it takes this
package) are two classes; the brand they share is `Symbol.for`'s.

## Binding the engine checks

An operations package runs every check on its own engine, directly, through `directHost` and its
notation's reading. The toy engine in `./conformance` is the worked reference: `toySubject` and
`TOY_READING` show every member a subject and a reading have.

```ts
import { test } from "vitest";
import {
  CONFORMANCE,
  directHost,
  type KitReading,
  type KitSubject,
} from "@miragon/modeler-operations/conformance";

const subject: KitSubject = contextMapSubject(); // the engine, fixtures, boxes, canaries, ...
const reading: KitReading = {
  template: () => newContextMapText("Kit"),
  graphIds: (_s, text) => graphIdsOf(text),
  graphChanges: (_s, before, after) => changedIdsBetween(before, after),
  errors: (_s, text) => findingsOf(text).length,
  catalogNames: () => ({ noun: "Context Map", refusalPrefix: "context-map-edit" }),
  jsonDocument: () => true,
};

for (const [name, check] of Object.entries(CONFORMANCE)) {
  test(`${name} holds for the Context Map engine`, () => check(subject, directHost(reading)));
}
```

A new check comes with a saboteur: a toy with one bug that fails exactly that check
([CONTRIBUTING.md](../../CONTRIBUTING.md#the-operations-kit)).

## Moved as measured

The files under `src/core`, `src/kit`, `src/reading` and `src/conformance` (but the folders'
`index.ts`), and the tests `test/kit-*.ts` and `test/geometry.test.ts` (designIQ's
`kit-geometry.test.ts`, named after the file it tests) with their fixture, are copied from designIQ
(Miragon/design-iq) at commit `583acfd477e32001989bf952be3c046252844aca` (Miragon/design-iq#626), without its history:
`src/core` and `src/kit` from `packages/model-engines/src`, `src/reading` from
`packages/notations/reading/kit`, and `src/conformance` and the tests from
`packages/model-engines/test`. The first copy was of `88f47b9`; designIQ then reworked the files
to the suite's architecture rules (every function has an owner, the size limits, no group of free
functions on one type), and the suite copied them again with the same recipe. Their comments still
cite
designIQ's paths and notes. The kit's checks were measured in designIQ against its engines, so
until each notation's operations package has replaced designIQ's engine, a line of a moved file
changes only for one of the reasons of
[the rule of the board's port](../../modelers/board/AGENTS.md#the-rule-of-this-port-moved-as-measured):
here the new layout with its `.js` specifiers, an import of another folder naming that folder's
`index.ts` (reason 1), and the suite's tooling, which formats
with Prettier and runs the tests in Vitest (reason 7). Any other change is a fix the owner decides
on, with a test that fails without it (reason 5).

## Third-party code

The package is MIT. `src/kit/manhattan.ts` ports the layout utilities of diagram-js 15.30.1 (MIT,
Camunda Services GmbH); its notice opens that file and stays in `dist/index.js` as a legal comment,
and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) carries it too. path-intersection is a
dependency, not bundled: a bundle that inlines it carries its LICENSE and its NOTICE (Snap.svg,
Apache-2.0).

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture.

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

MIT
