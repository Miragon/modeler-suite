# @miragon/value-chain-operations

[![npm](https://img.shields.io/npm/v/@miragon/value-chain-operations)](https://www.npmjs.com/package/@miragon/value-chain-operations)
[![License: MIT](https://img.shields.io/github/license/Miragon/modeler-suite)](https://github.com/Miragon/modeler-suite/blob/main/modelers/value-chain/LICENSE)

Edit a `.vc.json` file with operations, and read what it holds, without a canvas. A [value chain](https://miragon.github.io/modeler-suite/modelers/value-chain) shows the steps that create value for a business, their sub-steps and the organizational units responsible for them. This package is for a host that changes value chains from code, such as an MCP server: the host takes the chain's text and a list of operations, and gets the new text and a report back.

## What you get

- **An engine:** `valueChainEngine.apply(text, operations, context)` adds, changes, moves, connects and removes steps and org units, places what is new, draws the connections it touched as the Value Chain Modeler draws them, and answers the file's canonical text with a report. No operation takes a coordinate: a step goes `after`, `before` or `under` another, an org unit `for` a step. Only steps are moved: an org unit goes along when every step it is assigned to moves. Its `catalog` describes every operation, with a [zod](https://zod.dev/) schema for each.
- **Three layout modes:** `valueChainEngine.layout(text, "tidy", context)` moves elements that overlap apart, `"redraw"` lays the whole chain out anew, `"repair"` moves nothing and draws anew the connections that do not reach their two elements.
- **A reading:** `new ValueChainSource(text).graph()` gives the chain as a graph of nodes and edges, `new ValueChainView(graph).derived()` its counts and a summary, `new ValueChainOutline(graph).model()` its outline, and `new ValueChainFindings(text).all()` what is wrong with it.

The engine and its reports stand on [`@miragon/modeler-operations`](https://www.npmjs.com/package/@miragon/modeler-operations), the kit every operations package of the suite builds on, and on [`@miragon/value-chain-schema-model`](https://www.npmjs.com/package/@miragon/value-chain-schema-model), which the Value Chain Modeler reads and writes its files with. Both come along as dependencies.

## Install

```bash
npm install @miragon/value-chain-operations @miragon/value-chain-schema-model @miragon/modeler-operations zod
```

`zod` is a peer dependency, so that your schemas and the engine's are one zod's. The schema model and the kit come along with the package; name them too when you import from them, as the example below does.

## Get started

```ts
import { type EngineContext, isEngineRefusal } from "@miragon/modeler-operations";
import {
  valueChainEngine,
  ValueChainFindings,
  ValueChainOutline,
  ValueChainSource,
} from "@miragon/value-chain-operations";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";

const context: EngineContext = {
  path: "chains/shop.vc.json",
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
  const { text, report } = await valueChainEngine.apply(
    valueChainNotation.newModelText("Shop"),
    [
      { op: "add", kind: "step", name: "Buy", as: "$buy" },
      { op: "add", kind: "step", name: "Sell", after: "$buy", as: "$sell" },
      { op: "add", kind: "step", name: "Check out", under: "$sell" },
      { op: "add", kind: "orgUnit", name: "Purchasing", for: "$buy" },
    ],
    context,
  );
  report.created; // ['step step-buy "Buy"', …]

  const outline = new ValueChainOutline(new ValueChainSource(text).graph()).model();
  outline.counts; // { elements: 4, steps: 3, orgUnits: 1, connections: 3 }
  new ValueChainFindings(text).all(); // []
} catch (error) {
  // an operation the engine does not carry out: a code, and a message for whoever sent it
  if (!isEngineRefusal(error)) throw error;
  console.error(error.code, error.message);
}
```

The engine applies all operations or none. It reads and writes no file: you save `text`.

## Entries

- **`.`** holds the engine and the whole reading.
- **`./reading`** holds `ValueChainSource`, `ValueChainView` and `ValueChainOutline`.
- **`./findings`** holds `ValueChainFindings` and its codes, for a validator.

`./reading` loads the kit alone, `./findings` the schema model with its zod, and neither loads the engine. All three run in Node, in a worker and in the browser: they import no Node builtin and no DOM library.

The package is published as ES modules only, as the kit is. A CommonJS caller loads it with `import()`, or with `require()` on Node 22.12 and later.

## Moved as measured

The files under `src/engine` and `src/reading`, and the tests with their fixtures, are copied from designIQ (Miragon/design-iq) at commit `83e1a2a4`, without its history: `src/engine` from `packages/model-engines/src/value-chain`, `src/reading` from `packages/notations/reading/value-chain`, and the tests from the `test` folders of the two packages. Their comments still cite designIQ's paths and notes. Written here are the entries `src/index.ts`, `src/reading.ts` and `src/findings.ts`, `test/engine.conformance.test.ts` and the `test/*.sync.test.ts`.

Until designIQ has replaced its own engine with this one, a line of a moved file changes only for one of the reasons of [the rule of the board's port](https://github.com/Miragon/modeler-suite/blob/main/modelers/board/CLAUDE.md#the-rule-of-this-port-moved-as-measured): here the new layout with its `.js` specifiers and a test's name, which is that of the file it tests (reason 1), and the suite's tooling, which formats with Prettier and runs the tests in Vitest (reason 7). Any other change is a fix the owner decides on, with a test that fails without it (reason 5).

`test/engine.conformance.test.ts` runs the kit's engine checks (`@miragon/modeler-operations/conformance`) on this engine.

## Help and feedback

- **Documentation:** the [Value Chain modeler](https://miragon.github.io/modeler-suite/modelers/value-chain), and [the file format](https://miragon.github.io/modeler-suite/modelers/value-chain/format).
- **Bugs and ideas:** [open an issue](https://github.com/Miragon/modeler-suite/issues).

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture.

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

[MIT](https://github.com/Miragon/modeler-suite/blob/main/modelers/value-chain/LICENSE) © Miragon GmbH
