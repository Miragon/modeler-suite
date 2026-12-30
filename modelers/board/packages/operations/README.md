# @miragon/board-operations

[![npm](https://img.shields.io/npm/v/@miragon/board-operations)](https://www.npmjs.com/package/@miragon/board-operations)
[![License: MIT](https://img.shields.io/github/license/Miragon/modeler-suite)](https://github.com/Miragon/modeler-suite/blob/main/modelers/board/LICENSE)

Edit a `.board` file with operations, and read what it holds, without a canvas. A [board](https://github.com/Miragon/modeler-suite/tree/main/modelers/board#readme) is a canvas of a repository's own files: models next to notes, images, groups and arrows. This package is for a host that changes boards from code, such as an MCP server: the host takes the board's text and a list of operations, and gets the new text and a report back.

## What you get

- **An engine:** `boardEngine(files).apply(text, operations, context)` adds, changes, moves, groups, connects and removes models, notes, groups and arrows, places what is new, and answers the file's canonical text with a report. An image that is on the board can be moved, grouped, connected and removed, but not added. Its `catalog` describes every operation, with a [zod](https://zod.dev/) schema for each.
- **Two layout modes:** `boardEngine(files).layout(text, "tidy", context)` moves nodes that overlap apart, `"repair"` turns every arrow to the sides its ends face. There is no `"redraw"`: how a board is arranged is its author's.
- **A reading:** `new BoardSource(text, files).graph()` gives the board as a graph of nodes and edges, `new BoardOverview(graph).derived()` its counts and a summary, `new BoardOutline(graph).model()` its outline, and `new BoardFindings(text, files).all()` what is wrong with it.

`files` is your rule for the files a board shows. A board stores only where a model lies, so you say which path is a model, of which notation, and whether a board can show it: give `unshown` (`"a Markdown document"`) for a model it cannot show, and the notation `"board"` for a `.board` file, since no board shows another.

The engine and its reports stand on [`@miragon/modeler-operations`](https://www.npmjs.com/package/@miragon/modeler-operations), the kit every operations package of the suite builds on, and on [`@miragon/board-schema-model`](https://www.npmjs.com/package/@miragon/board-schema-model), which the board reads and writes its files with. Both come along as dependencies.

## Install

```bash
npm install @miragon/board-operations @miragon/board-schema-model @miragon/modeler-operations zod
```

`zod` is a peer dependency, so that your schemas and the engine's are one zod's. The schema model and the kit come along with the package; name them too when you import from them, as the example below does.

## Get started

```ts
import {
  boardEngine,
  BoardFindings,
  BoardOutline,
  BoardSource,
  type ModelFiles,
} from "@miragon/board-operations";
import { newBoardText } from "@miragon/board-schema-model";
import { type EngineContext, isEngineRefusal } from "@miragon/modeler-operations";

// which files are models: here Wardley Maps, by their extension
const files: ModelFiles = {
  modelAt: (path) => {
    const id = /([^/]+)\.owm$/.exec(path)?.[1];
    return id === undefined ? undefined : { notation: "wardley", id };
  },
};

const context: EngineContext = {
  path: "boards/shop.board",
  // the models of the repository: a board shows one of them and refuses any other path
  refs: { models: [{ path: "maps/shop.owm", notation: "wardley", id: "shop" }] },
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
  const { text, report } = await boardEngine(files).apply(
    newBoardText("Shop"),
    [
      { op: "add", kind: "model", file: "maps/shop.owm", as: "$map" },
      { op: "add", kind: "note", text: "Who runs the checkout?", rightOf: "$map", as: "$question" },
      { op: "connect", source: "$question", target: "$map" },
    ],
    context,
  );
  report.created; // ['model node n_shop_wardley "maps/shop.owm"', …]

  const outline = new BoardOutline(new BoardSource(text, files).graph()).model();
  outline.counts; // { models: 1, notes: 1, images: 0, groups: 0, arrows: 1 }
  new BoardFindings(text, files).all(); // []
} catch (error) {
  // an operation the engine does not carry out: a code, and a message for whoever sent it
  if (!isEngineRefusal(error)) throw error;
  console.error(error.code, error.message);
}
```

The engine applies all operations or none. It reads and writes no file: you save `text`.

## Entries

- **`.`** holds the engine and the whole reading.
- **`./reading`** holds `BoardSource`, `BoardOverview` and `BoardOutline`.
- **`./findings`** holds `BoardFindings` and its codes, for a validator.

`./reading` loads the kit and the schema model, `./findings` the schema model alone, and neither loads the engine or zod. All three run in Node, in a worker and in the browser: they import no Node builtin and no DOM library.

The package is published as ES modules only, as the kit is. A CommonJS caller loads it with `import()`, or with `require()` on Node 22.12 and later.

## Moved as measured

The files under `src/engine` and `src/reading`, and the tests with their fixtures, are copied from designIQ (Miragon/design-iq) at commit `46213dce`, without its history: `src/engine` from `packages/model-engines/src/board`, `src/reading` from `packages/notations/reading/board`, and the tests from the `test` folders of the two packages. Their comments still cite designIQ's paths and notes. Written here are the entries `src/index.ts`, `src/reading.ts` and `src/findings.ts`, `test/engine.conformance.test.ts` and the `test/*.sync.test.ts`.

Until designIQ has replaced its own engine with this one, a line of a moved file changes only for one of the reasons of [the rule of the board's port](https://github.com/Miragon/modeler-suite/blob/main/modelers/board/AGENTS.md#the-rule-of-this-port-moved-as-measured): here the new layout with its `.js` specifiers and a test's name, which is that of the file it tests (reason 1), and the suite's tooling, which formats with Prettier and runs the tests in Vitest (reason 7). Any other change is a fix the owner decides on, with a test that fails without it (reason 5).

`test/engine.conformance.test.ts` runs the kit's engine checks (`@miragon/modeler-operations/conformance`) on this engine.

## Help and feedback

- **Documentation:** the [Modeler Board](https://github.com/Miragon/modeler-suite/tree/main/modelers/board#readme), a preview.
- **Bugs and ideas:** [open an issue](https://github.com/Miragon/modeler-suite/issues).

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture.

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

[MIT](https://github.com/Miragon/modeler-suite/blob/main/modelers/board/LICENSE) © Miragon GmbH
