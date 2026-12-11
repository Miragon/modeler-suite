# @miragon/context-maps-cml

[![npm](https://img.shields.io/npm/v/@miragon/context-maps-cml)](https://www.npmjs.com/package/@miragon/context-maps-cml)
[![License: MIT](https://img.shields.io/github/license/Miragon/modeler-suite)](https://github.com/Miragon/modeler-suite/blob/main/modelers/context-maps/LICENSE)

Read a [Context Mapper](https://contextmapper.org/) `.cml` file into a Context Maps document, and write a document back as CML. This is how the [Context Maps Modeler](https://miragon.github.io/modeler-suite/modelers/context-maps) imports and exports CML.

## What you get

- **Import:** `parseCml(text)` reads the strategic part of CML, the `ContextMap` with its `contains` list and its relationships, into a [`@miragon/context-maps-schema-model`](https://www.npmjs.com/package/@miragon/context-maps-schema-model) document.
- **Export:** `serializeCml(document)` writes a document as CML: a `ContextMap` block with its relationships, and a `BoundedContext` for each context.
- **Findings instead of failures:** a role it does not know or an arrow statement it cannot read comes back as a warning in `diagnostics`, next to the document; a text without a `ContextMap` block as an error.
- **Safe on untrusted input:** one linear pass over the text, no backtracking regular expressions, no DOM. It runs in the browser, in Node and in a CLI.

## Install

```bash
npm install @miragon/context-maps-cml
```

`@miragon/context-maps-schema-model` comes along as a dependency and gives you the document's types, its validation and its JSON.

## Get started

```ts
import { parseCml, serializeCml } from "@miragon/context-maps-cml";

const { document, diagnostics } = parseCml(`
ContextMap InsuranceContextMap {
  contains CustomerManagement, PolicyManagement, RiskManagement

  CustomerManagement [U,OHS,PL]->[D,ACL] PolicyManagement {
    implementationTechnology = "RESTful HTTP"
  }
  PolicyManagement [SK]<->[SK] RiskManagement
}
`);

document.title; // "InsuranceContextMap"
document.relationships; // an upstream-downstream with OHS, PL and ACL, and a shared kernel
diagnostics; // [] here; each entry has a severity ("warning" | "error") and a message

const cml = serializeCml(document); // back to a ContextMap block
```

## What it reads and writes

| In CML                                                  | In the document                                                                |
| ------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `contains A, B`                                         | one bounded context per name, laid out on a grid (CML carries no positions)    |
| `A [U,OHS,PL]->[D,ACL] B`, `A [D,ACL]<-[U,OHS] B`       | `upstream-downstream` from the upstream to the downstream side, with its roles |
| `[U,S]->[D,C]`, `A Customer-Supplier B`                 | `customer-supplier`; in the keyword form the left operand is the customer      |
| `A Upstream-Downstream B`, `A Downstream-Upstream B`    | `upstream-downstream`, oriented by the keyword                                 |
| `[P]<->[P]`, `Partnership`                              | `partnership`                                                                  |
| `[SK]<->[SK]`, `Shared-Kernel`                          | `shared-kernel`                                                                |
| `implementationTechnology = "…"`                        | the relationship's `implementationTechnology`                                  |
| `// Separate Ways: A and B` (CML has no keyword for it) | `separate-ways`; the export writes this comment and the import reads it back   |

Upstream roles are `OHS` and `PL`, downstream roles `ACL` and `CF` (also written `CONFORMIST`). An unknown role is ignored with a warning.

## Limits

It is not a full CML implementation: it reads the `ContextMap` block and nothing else. Tactical Domain-Driven Design (`Aggregate`, `Entity`, `Service` and the like) and the bodies of standalone `BoundedContext { … }` declarations are left out without a warning, as is a relationship in keyword form it does not recognise. Positions, sizes, colours and subdomain types of the document have no place in CML and are lost on export; the import lays the contexts out on a grid.

## Help and feedback

- **Documentation:** the Context Maps Modeler at [miragon.github.io/modeler-suite](https://miragon.github.io/modeler-suite/modelers/context-maps).
- **Bugs and ideas:** [open an issue](https://github.com/Miragon/modeler-suite/issues).

## Sponsor

We keep @miragon/context-maps-cml open source and maintain it between client projects. If you move maps between Context Mapper and your tools with it, we'd appreciate it if you give it a star on GitHub or [sponsor it](https://github.com/sponsors/Miragon).

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture. It reads and writes the CML of [Context Mapper](https://contextmapper.org/).

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

[MIT](https://github.com/Miragon/modeler-suite/blob/main/modelers/context-maps/LICENSE) © Miragon GmbH
