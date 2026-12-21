# @miragon/event-storming-dsl

[![npm](https://img.shields.io/npm/v/@miragon/event-storming-dsl)](https://www.npmjs.com/package/@miragon/event-storming-dsl)
[![License: MIT](https://img.shields.io/github/license/Miragon/modeler-suite)](https://github.com/Miragon/modeler-suite/blob/main/modelers/event-storming/LICENSE)

DOM-free bridge between the Event Storming `.storm` text DSL and the `EventStormingBoard`
model, as a lossless round-trip.

## Install

```bash
npm install @miragon/event-storming-dsl
```

## Usage

```ts
import { parseDSL, serializeDSL } from "@miragon/event-storming-dsl";

const board = parseDSL(`title Order Checkout
actor Customer [80, 300]
command Place Order [240, 300]
event Order Placed [620, 300]
Customer -> Place Order`);

const text = serializeDSL(board); // back to .storm text, losslessly
```

### A new board

`eventStormingNotation.newModelText(title)` (from `@miragon/event-storming-dsl/notation`) is the
text of a new, empty board with that title, exactly as `serializeDSL` writes it, so the first save
of a board created from it changes nothing: `eventStormingNotation.newModelText("Order Checkout")` is `"title Order Checkout\n"`. The title becomes one line (each
run of white space and control characters one space, the ends trimmed), and its comment markers
are written as in a sticky's name (`//` as `∕∕`), since the parser would cut the title there.

### The notation, for a host without a canvas

`@miragon/event-storming-dsl/notation` exports `eventStormingNotation`, the `NotationDescriptor` of
[`@miragon/modeler-api`](../../../../packages/api/README.md#the-notation-descriptor) that
Confluence, the VS Code extension and agents read instead of the renderer: its names, the `.storm`
suffix, the themes the canvas draws in (light only), the example and `withExampleInserted`,
`newModelText`, the three-way merge of two edits (the board's title, style and level field by
field, the elements by id, the arrows by their ends; a conflict throws a `MergeConflictError`),
the parser's findings as warnings with their codes, and the outline (every sticky along the
timeline, then each named aggregate with its commands and events).

```ts
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";

eventStormingNotation.findings(text); // [{ code: "arrow-unknown-end", severity: "warning", line, … }]
eventStormingNotation.merge(lastSynced, external, draft); // the merged .storm text
```

## The `.storm` format

One statement per line. Coordinates are `[x, y]` in board pixels (x first), optional
(default `[0, 0]`) and unbounded: the canvas is free.

```
title Order Checkout            // config; also: style classic|dark
event Order Placed [620, 300]
command Place Order [240, 300] (color #ff0000)     // optional color override
actor Customer [80, 300]
aggregate Order [420, 290]
policy When order placed, ship it [800, 300]
readmodel Order Status [620, 120]
external Payment Provider [420, 520]
hotspot Double payment on retry? [620, 520]
note Design-level session [80, 80]
line [[100,100],[200,150],[180,240]] (dashed)      // freeform drawing

// arrows: name-referenced, optional label after ;
Customer -> Place Order
Order Placed -> When order placed, ship it; async
```

Unknown lines and comments are kept losslessly in `rawPassthrough`;
`parseDSLWithDiagnostics` reports uninterpretable lines with 1-based line numbers instead of
throwing.

## Diagnostics

`parseDSLWithDiagnostics(text)` returns the board and its findings, each
`{ line, code, message, text }`: the 1-based line, the kind of finding, a sentence for people and
the trimmed source line (for the `pin-host-*` and `arrow-*` codes without its comments). A program
switches on `code`, which stays as it is while a message's words may change.
`PARSE_DIAGNOSTIC_CODES` lists every code, `ParseDiagnosticCode` is their union. Each code names
its subject first and its problem last (`id-duplicate`, `arrow-target-not-found`), in the grammar
every modeler of the suite shares
([Finding codes](https://github.com/Miragon/modeler-suite/blob/main/CONTRIBUTING.md#finding-codes)).

```ts
import { parseDSLWithDiagnostics } from "@miragon/event-storming-dsl";

for (const { line, code } of parseDSLWithDiagnostics(text).diagnostics) {
  if (code === "arrow-target-not-found") console.warn(`line ${line}: the arrow points nowhere`);
}
```

| Code                     | Finding                                                                                  |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| `style-unknown`          | a `style` other than `classic` or `dark`: the line stays in `rawPassthrough`             |
| `level-unknown`          | a `level` other than `big-picture`, `process` or `design`: the line stays                |
| `sticky-unreadable`      | a sticky without a label or with malformed coordinates: the line stays                   |
| `note-unreadable`        | a note with malformed coordinates: the line stays                                        |
| `drawing-unreadable`     | a `line` without two readable points: the line stays                                     |
| `id-unreadable`          | an `(id …)` outside `A-Za-z0-9_-`                                                        |
| `id-reserved`            | an `(id …)` the board keeps for itself: the element gets a new id                        |
| `id-duplicate`           | an `(id …)` an earlier element has: the element gets a new id                            |
| `pin-not-allowed`        | `(on …)` on an element other than an actor, a hotspot or a note                          |
| `size-not-allowed`       | `(size …)` on an element other than a note                                               |
| `align-not-allowed`      | `(align …)` on an element other than a note                                              |
| `size-unreadable`        | a note's `(size …)` that is malformed, not positive or beyond 1e38                       |
| `align-unreadable`       | a note's `(align …)` with unknown words                                                  |
| `pin-host-not-found`     | `(on …)` names no element of the board: the element stays unpinned                       |
| `pin-host-not-allowed`   | `(on …)` names an element that takes no pins: the element stays unpinned                 |
| `arrow-source-not-found` | an arrow from a name or `#id` that is not on the board: the line stays, without an arrow |
| `arrow-target-not-found` | an arrow to a name or `#id` that is not on the board: the line stays, without an arrow   |
| `arrow-end-not-allowed`  | an arrow from or to a note or a drawing (by `#id`): the line stays, without an arrow     |

The five codes of a line that stays share the message "Couldn't read this line. It stays in the
file unchanged."; the code tells them apart.

## Ids

Every element has an id, which the text carries as `(id …)` only where the parser would not derive
the same one. `IdAllocator` is the parser's own allocation, `STICKY_ID_PREFIXES` the prefix of each
sticky kind. Going through a board's lines in order, skipping the lines that stay in
`rawPassthrough`, `claim` an element's explicit id (false when an earlier element has it or the
board keeps it for itself) and `alloc` one otherwise: a sticky as
`alloc(STICKY_ID_PREFIXES[kind], label)`, a note as `alloc("note", text || "note")`, a drawing as
`alloc("draw", "line")`. Each element then gets the id the modeler gives it. `peek` tells the next
id without taking it.

```ts
import { IdAllocator, STICKY_ID_PREFIXES } from "@miragon/event-storming-dsl";

const ids = new IdAllocator();
ids.alloc(STICKY_ID_PREFIXES.event!, "Order Placed"); // "event_order_placed"
ids.alloc(STICKY_ID_PREFIXES.event!, "Order Placed"); // "event_order_placed_2"
ids.claim("event-storming-root"); // false: the board's own
```

Arrows are numbered after the elements, `arrow_1`, `arrow_2`, …, skipping an id an element has.

Part of the [Event Storming Modeler](https://github.com/Miragon/modeler-suite/tree/main/modelers/event-storming) in the [Miragon modeler suite](https://github.com/Miragon/modeler-suite).

## Sponsor

We keep @miragon/event-storming-dsl open source and maintain it between client projects. If your tool reads or writes `.storm` files with it, we'd appreciate it if you give it a star on GitHub or [sponsor it](https://github.com/sponsors/Miragon).

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture.

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

MIT
