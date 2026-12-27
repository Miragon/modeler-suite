# @miragon/context-maps-operations

[![npm](https://img.shields.io/npm/v/@miragon/context-maps-operations)](https://www.npmjs.com/package/@miragon/context-maps-operations)
[![License: MIT](https://img.shields.io/github/license/Miragon/modeler-suite)](https://github.com/Miragon/modeler-suite/blob/main/modelers/context-maps/LICENSE)

Edit a `.cm.json` [Context Map](https://miragon.github.io/modeler-suite/modelers/context-maps) with operations, and read what it holds, without a canvas. It is for a host that changes maps from code, such as an MCP server: the host takes the map's text and a list of operations, and gets the new text and a report back.

## What you get

- **An engine:** `contextMapEngine.apply(text, operations, context)` adds, changes, moves, connects and removes contexts and relationships, places new contexts, checks the map's rules and answers the file's canonical text with a report. Its `catalog` describes every operation, with a [zod](https://zod.dev/) schema for each.
- **Two layout modes:** `contextMapEngine.layout(text, "tidy", context)` moves contexts that overlap apart, `"redraw"` places the whole map anew.
- **A reading:** `new ContextMapSource(text).graph()` gives the map as a graph of nodes and edges, `new ContextMapView(graph).derived()` its counts and a summary, `new ContextMapOutline(graph).model()` its outline, and `new ContextMapFindings(text).all()` what is wrong with it.

The engine and its reports stand on [`@miragon/modeler-operations`](https://www.npmjs.com/package/@miragon/modeler-operations), the kit every operations package of the suite builds on, and on [`@miragon/context-maps-schema-model`](https://www.npmjs.com/package/@miragon/context-maps-schema-model), which the Context Maps Modeler reads and writes its files with. Both come along as dependencies.

## Install

```bash
npm install @miragon/context-maps-operations @miragon/context-maps-schema-model @miragon/modeler-operations zod
```

`zod` is a peer dependency, so that your schemas and the engine's are one zod's. The schema model and the kit come along with the package; name them too when you import from them, as the example below does.

## Get started

```ts
import {
  contextMapEngine,
  ContextMapFindings,
  ContextMapOutline,
  ContextMapSource,
} from "@miragon/context-maps-operations";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";
import { type EngineContext, isEngineRefusal } from "@miragon/modeler-operations";

const context: EngineContext = {
  path: "maps/shop.cm.json",
  // what your tools are called: the engine names them where it tells a caller what to do next
  words: {
    outline: "get_outline",
    edit: "edit_model",
    operations: "describe_operations",
    layout: "layout_model",
    validate: "validate",
  },
};

try {
  const { text, report } = await contextMapEngine.apply(
    contextMapsNotation.newModelText("Shop"),
    [
      { op: "add", kind: "core", name: "Orders", as: "$orders" },
      { op: "add", kind: "generic", name: "Billing", as: "$billing", rightOf: "$orders" },
      {
        op: "connect",
        pattern: "upstream-downstream",
        upstream: "$orders",
        downstream: "$billing",
      },
    ],
    context,
  );
  report.created; // ['core context ctx_orders "Orders"', 'generic context ctx_billing "Billing"', …]

  const outline = new ContextMapOutline(new ContextMapSource(text).graph()).model();
  outline.counts; // { contexts: 2, relationships: 1 }
  new ContextMapFindings(text).all(); // []
} catch (error) {
  // an operation the engine does not carry out: a code, and a message for whoever sent it
  if (!isEngineRefusal(error)) throw error;
  console.error(error.code, error.message);
}
```

The engine applies all operations or none. It reads and writes no file: you save `text`.

## Entries

- **`.`** holds the engine and the whole reading.
- **`./reading`** holds `ContextMapSource`, `ContextMapView` and `ContextMapOutline` alone. They need neither the schema model nor zod, so a page that lists maps can load them without either.

Both entries run in Node, in a worker and in the browser: they import no Node builtin and no DOM library.

The package is published as ES modules only, as the kit is. A CommonJS caller loads it with `import()`, or with `require()` on Node 22.12 and later.

## Moved as measured

The files under `src/engine` and `src/reading`, and the tests with their fixtures, are copied from designIQ (Miragon/design-iq) at commit `bca62150`, without its history: `src/engine` from `packages/model-engines/src/context-map`, `src/reading` from `packages/notations/reading/context-map`, and the tests from the `test` folders of the two packages. Their comments still cite designIQ's paths and notes. Written here are the entries `src/index.ts` and `src/reading.ts`, `test/engine.conformance.test.ts` and the `test/*.sync.test.ts`.

Until designIQ has replaced its own engine with this one, a line of a moved file changes only for one of the reasons of [the rule of the board's port](https://github.com/Miragon/modeler-suite/blob/main/modelers/board/CLAUDE.md#the-rule-of-this-port-moved-as-measured): here the new layout with its `.js` specifiers and a test's name, which is that of the file it tests (reason 1), and the suite's tooling, which formats with Prettier and runs the tests in Vitest (reason 7). Any other change is a fix the owner decides on, with a test that fails without it (reason 5).

`test/engine.conformance.test.ts` runs the kit's engine checks (`@miragon/modeler-operations/conformance`) on this engine.

## Help and feedback

- **Documentation:** the Context Maps Modeler at [miragon.github.io/modeler-suite](https://miragon.github.io/modeler-suite/modelers/context-maps).
- **Bugs and ideas:** [open an issue](https://github.com/Miragon/modeler-suite/issues).

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture.

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

[MIT](https://github.com/Miragon/modeler-suite/blob/main/modelers/context-maps/LICENSE) © Miragon GmbH
