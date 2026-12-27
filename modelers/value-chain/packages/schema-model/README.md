# @miragon/value-chain-schema-model

[![npm](https://img.shields.io/npm/v/@miragon/value-chain-schema-model)](https://www.npmjs.com/package/@miragon/value-chain-schema-model)
[![License: MIT](https://img.shields.io/github/license/Miragon/modeler-suite)](https://github.com/Miragon/modeler-suite/blob/main/modelers/value-chain/LICENSE)

The **DOM-free core** of the [Value Chain Modeler](https://github.com/Miragon/modeler-suite/tree/main/modelers/value-chain):
types, Zod validation, migrations and deterministic JSON serialization for value chain diagrams
(ARIS-style _Wertschöpfungskettendiagramme_, `*.vc` / `*.vc.json`).

Plain TypeScript with no diagram-js and no DOM, so it runs in the browser, in Node and in CLIs.
The browser renderer
[`@miragon/value-chain-renderer`](https://www.npmjs.com/package/@miragon/value-chain-renderer),
the web app and the VS Code extension all build on it.

## Install

```bash
npm install @miragon/value-chain-schema-model
```

Ships ESM and CommonJS builds with type declarations. `zod` (^4.6.0) is a peer dependency, so the
package validates with your app's copy of Zod instead of bringing a second one.

## Usage

```ts
import { readFile } from "node:fs/promises";
import {
  createEmptyDocument,
  parseDocumentJSON,
  serializeDocument,
} from "@miragon/value-chain-schema-model";

const doc = parseDocumentJSON(await readFile("landscape.vc.json", "utf8")); // migrate + validate
const json = serializeDocument(doc); // stable output for clean Git diffs

const empty = createEmptyDocument("My value chain");
```

| Export                                        | Purpose                                                                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `loadDocument(data)` / `parseDocumentJSON(s)` | Migrate older documents to `CURRENT_SCHEMA_VERSION`, then validate. Use these for any external input.               |
| `validateDocument(data)`                      | Zod schema plus invariants: unique ids, reserved ids, resolvable endpoints, the relation/element-type matrix.       |
| `documentIssues(data)`                        | The same checks as a list of findings, each with its code and JSON path, for editors that point at the broken spot. |
| `connectionAllowed(type, source, target)`     | The relation matrix: `sequence`/`hierarchy` link steps, `assignment` links an org unit with a step.                 |
| `serializeDocument(doc)`                      | Deterministic JSON: elements and connections sorted by id, keys deep-sorted, numbers rounded to 3 decimals.         |
| `createEmptyDocument(name?)`                  | A valid, empty document.                                                                                            |
| `documentFromText(text)`                      | The diagram a `.vc` text describes: a blank text is an empty one named `BLANK_DOCUMENT_NAME`, any other must parse. |
| `documentExtensions(doc)` and its siblings    | The fields a document, its meta, an element or a connection carries beyond the schema (kept, see below).            |
| `valueChainDocumentSchema` & element schemas  | The raw Zod schemas.                                                                                                |
| `ValueChainDocument`, `DiagramElement`, …     | TypeScript types of the persisted format.                                                                           |

## The notation entry

`@miragon/value-chain-schema-model/notation` exports `valueChainNotation`, the `NotationDescriptor` of
[`@miragon/modeler-api`](https://www.npmjs.com/package/@miragon/modeler-api): what a host without a
canvas (Confluence, the extension side of VS Code, an agent) knows of value chains. Its names and
suffixes (`.vc`, `.vc.json`), the themes the canvas draws in, the Porter example and
`withExampleInserted`, `newModelText`, the three-way `merge` of two texts, the `findings` of a text
(each an error with its code and its range in lines and columns) and the `outline` (the steps along
the chain with their sub-steps, the organizational units with their steps).

```ts
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";

const findings = valueChainNotation.findings(text); // [{ code: "id-duplicate", line: 12, … }]
```

## Finding codes

Each finding of `documentIssues` and of the notation carries a `code`, `<subject>-<problem>`; hosts
switch on it, the message may be reworded. `DOCUMENT_ISSUE_CODES` lists all of them but
`json-unreadable`, which only the notation's findings carry:

| Code                          | The finding                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------------- |
| `json-unreadable`             | the text is no JSON (only in the notation's findings)                              |
| `key-reserved`                | a `__proto__` key                                                                  |
| `nesting-outside-limits`      | objects and arrays nested deeper than `MAX_NESTING_DEPTH`                          |
| `schema-version-unknown`      | a `schemaVersion` newer than this package knows                                    |
| `field-missing`               | a field the schema needs is absent                                                 |
| `field-unknown`               | a key `bounds` or a waypoint does not know                                         |
| `value-empty`                 | an empty id, link or colour                                                        |
| `value-outside-limits`        | a number beyond its limits (`COORDINATE_LIMIT`, a size below 1), too few waypoints |
| `value-unknown`               | an `elementType` or `connectionType` the schema does not know                      |
| `value-unreadable`            | a value of the wrong type                                                          |
| `id-reserved`                 | an id the editor keeps for itself                                                  |
| `id-duplicate`                | an id used twice                                                                   |
| `connection-end-not-found`    | a connection's source or target that is no element                                 |
| `connection-loop-not-allowed` | a connection from an element to itself                                             |
| `connection-type-not-allowed` | a relation its kinds of element may not have                                       |

## Document format

```jsonc
{
  "schemaVersion": 1,
  "meta": { "name": "Porter Value Chain" },
  "elements": [
    {
      "id": "step-operations",
      "elementType": "step", // chevron
      "name": "Operations",
      "bounds": { "x": 280, "y": 124, "width": 160, "height": 60 },
    },
    {
      "id": "org-production",
      "elementType": "orgUnit", // ellipse
      "name": "Production",
      "bounds": { "x": 295, "y": 230, "width": 130, "height": 60 },
    },
  ],
  "connections": [
    {
      "id": "assign-1",
      "connectionType": "assignment", // or "sequence" | "hierarchy"
      "source": "step-operations",
      "target": "org-production",
      "waypoints": [
        { "x": 360, "y": 184 },
        { "x": 360, "y": 230 },
      ],
    },
  ],
}
```

Unknown keys on the document, `meta`, elements and connections survive load and serialization
(sorted, unrounded), so vendor extensions survive an edit. `bounds` and waypoints reject unknown
keys; unknown `elementType` or `connectionType` values are invalid. Reserved ids: `vc-root`,
`__implicitroot…` and built-in JavaScript property names (`constructor`, `toString`, …).
Coordinates and sizes stay within ±1e9 (`COORDINATE_LIMIT`), nesting within 100 levels
(`MAX_NESTING_DEPTH`); `documentIssues` reports at most the first 100 `__proto__` keys and
too-deep nestings.

A complete example lives in
[`example/porter.vc.json`](https://github.com/Miragon/modeler-suite/blob/main/modelers/value-chain/example/porter.vc.json).

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture.

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

[MIT](https://github.com/Miragon/modeler-suite/blob/main/modelers/value-chain/LICENSE)
