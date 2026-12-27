# @miragon/wardley-dsl

[![npm](https://img.shields.io/npm/v/@miragon/wardley-dsl)](https://www.npmjs.com/package/@miragon/wardley-dsl)
[![License: MIT](https://img.shields.io/github/license/Miragon/modeler-suite)](https://github.com/Miragon/modeler-suite/blob/main/modelers/wardley-maps/LICENSE)

DOM-free bridge between the [Online-Wardley-Maps](https://docs.onlinewardleymaps.com/) text DSL and
the `WardleyMap` model, as a lossless round-trip.

## Install

```bash
npm install @miragon/wardley-dsl
```

## Usage

```ts
import { parseDSL, serializeDSL } from "@miragon/wardley-dsl";

const map = parseDSL(`title Tea Shop
component Kettle [0.43, 0.35]
evolve Kettle 0.62`);

const text = serializeDSL(map); // back to OWM text, losslessly
```

### Diagnostics

`parseDSLWithDiagnostics(text)` returns the map and what the parser found on the way. Each
diagnostic has the 1-based `line`, that source line trimmed as `text`, a `message` for people and a
`code` for programs. A message may be reworded in any release, a code stays as it is: sort findings
by their code, never by their words.

```ts
import { parseDSLWithDiagnostics } from "@miragon/wardley-dsl";

const { diagnostics } = parseDSLWithDiagnostics(fileText);
const missing = diagnostics.filter((finding) => finding.code === "link-element-not-found");
```

`PARSE_DIAGNOSTIC_CODES` lists every code, and `ParseDiagnosticCode` is their union. Each code
names its subject first and its problem last (`link-name-missing`, `config-repeated`), in the
grammar every modeler of the suite shares
([Finding codes](https://github.com/Miragon/modeler-suite/blob/main/CONTRIBUTING.md#finding-codes)).
Diagnostics stop nothing: the map holds what could be read, and the table says what became of the
rest.

| Code                               | Reported when                                                                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `statement-unknown`                | a line starts with a word that is no keyword; the line is kept as written                                                                              |
| `line-unreadable`                  | a line starts with a keyword but cannot be read as its statement; kept as written                                                                      |
| `link-name-missing`                | a link (`->`, `+>`, …) lacks a name on one side; kept as written                                                                                       |
| `flow-direction-missing`           | a flow value `+'…'` has no `>`, `<` or `<>`; kept as written                                                                                           |
| `number-unreadable`                | a number in a coordinate, range, height or label offset cannot be read; ignored                                                                        |
| `link-element-not-found`           | a link names, on either side, an element that no line declares; kept as written                                                                        |
| `keyword-link-element-not-found`   | a link-shaped line that starts with a keyword (`Title Search +> X`) names an undeclared element on its right, so it is read as the keyword's statement |
| `evolve-component-not-found`       | an `evolve` names no component; kept as written, and the message says where a `(build)` or `inertia` in the name belongs                               |
| `method-component-not-found`       | a standalone `build`, `buy` or `outsource` names no component; kept as written                                                                         |
| `url-reference-not-found`          | a `url(Name)` has no `url Name [address]` line; ignored                                                                                                |
| `name-duplicate`                   | a name is declared again; the later element is renamed (`X 2`) and links bind to the first                                                             |
| `name-empty`                       | a name is only line breaks; it gets the type's default name                                                                                            |
| `name-reserved-text-escaped`       | a name holds a link operator, a comment marker or a leading `{`; they are written with look-alike characters                                           |
| `comment-marker-escaped`           | a text holds a `//` or `/*` that would start a comment once saved; written with look-alike characters                                                  |
| `text-before-ignored`              | text stands before the coordinates of a statement that takes none there; ignored                                                                       |
| `text-after-ignored`               | text after the coordinates or an evolve target that the statement cannot hold; ignored                                                                 |
| `suffix-misplaced`                 | a suffix such as `(color red)` stands before the coordinates or after an annotation's text; read as part of the name or text                           |
| `coordinate-clamped`               | a coordinate lies outside [0, 1]; clamped                                                                                                              |
| `method-name-missing`              | `build`, `buy` or `outsource` stands alone; kept, not used                                                                                             |
| `annotation-position-missing`      | an `annotation` has no position; kept, not drawn                                                                                                       |
| `annotations-box-position-missing` | `annotations` has no position; kept, not used                                                                                                          |
| `pipeline-range-missing`           | a `pipeline` has neither a range nor children, and no component has its name; kept, not drawn                                                          |
| `evolution-stages-unreadable`      | an `evolution` line has not four stages; kept unused, or removed when another `evolution` line sets them                                               |
| `y-axis-label-missing`             | a `y-axis` line has no label; kept unused, or removed when another `y-axis` line sets it                                                               |
| `config-repeated`                  | `title`, `style`, `size`, `evolution`, `y-axis` or `annotations` comes again; the later line wins                                                      |
| `evolve-repeated`                  | a component is evolved again; the later line wins                                                                                                      |
| `url-definition-repeated`          | `url Name [address]` comes again; the later one wins, the earlier is kept unused                                                                       |
| `method-replaced`                  | a standalone `build`, `buy` or `outsource` replaces the method the component had                                                                       |
| `y-axis-labels-unreadable`         | a `y-axis` has neither one label nor three; read as the message says                                                                                   |
| `pipeline-range-empty`             | a pipeline's range is empty or reversed; changed to one 0.05 wide                                                                                      |
| `size-outside-limits`              | `size` is below the smallest or above the largest plot; kept as written, drawn within the limits                                                       |
| `size-not-whole-pixels`            | `size` holds fractions of a pixel, which OWM does not read; kept as written                                                                            |
| `block-open-ignored`               | a `{` does not directly follow a pipeline line; ignored                                                                                                |
| `block-close-ignored`              | a `}` closes no pipeline block; ignored                                                                                                                |
| `pipeline-block-unclosed`          | a pipeline block is never closed; it ends at the next pipeline or at the end of the file                                                               |
| `block-component-misplaced`        | a component with `[visibility, maturity]` stands inside a pipeline block; read as a component of its own, not a child                                  |
| `block-comment-unclosed`           | a `/*` is never closed; the rest of the file is a comment                                                                                              |
| `comment-close-ignored`            | a kept line holds a `*/` that would end an unclosed `/*` on the next parse; removed from that line                                                     |

### Where each statement was read

`parseDSLWithSourceMap(text)` returns what `parseDSLWithDiagnostics` does and a `sourceMap`: the
line each statement was read from, keyed as the serializer writes it (`config:<keyword>`,
`url:<definition name>`, `element:<id>`, `child:<id>` for a pipeline block's child, `evolve:<id>`,
`edge:<id>`).

```ts
import { parseDSLWithSourceMap } from "@miragon/wardley-dsl";

const { sourceMap } = parseDSLWithSourceMap("title Shop\ncomponent Kettle [0.5, 0.5]\n");
sourceMap.primaryLineOf.get("element:cmp_kettle"); // 2
```

`secondaryLinesOf` names the other lines that feed a statement (a legacy `buy X`, or a repeated
config or evolve line the last one replaces), `passthrough` the line of each `rawPassthrough` entry,
`blocks` the `{` and `}` lines of each pipeline block, `rangeFromChildren` the pipelines whose
children span their range, `urlReferences` how an element's line referred to its address, and
`urlAddresses` every url definition as `locateUrlAddresses` lists it.

### A new map

`wardleyNotation.newModelText(title)` (from `@miragon/wardley-dsl/notation`) is the text of a new,
empty map with that title, exactly as `serializeDSL` writes it, so the first save of a map created
from it changes nothing: `wardleyNotation.newModelText("Tea Shop")` is `"title Tea Shop\n"`. The title becomes one line (each run of white space and control
characters one space, the ends trimmed), and its comment markers are written as `serializeDSL`
writes them (`//` as `∕∕`).

### Line breaks in names

A line break in a name, a note, an annotation or an `evolve` rename is written as a literal `\n`:

```ts
const map = parseDSL(`title Portal
anchor Customer\\nPortal [0.95, 0.5]
component Ledger [0.3, 0.7]
Customer\\nPortal -> Ledger`);

map.elements[0].label; // "Customer\nPortal"
```

References use the name with its `\n`, and `Customer\nPortal` differs from `Customer Portal`.
Leading and trailing breaks are dropped; a name of only breaks gets the type's default name, with a
diagnostic. A real backslash before `n` (`C:\new`) also reads as a break. Other OWM tools may show
`\n` as text.

### Writing edits back into hand-written text

`serializeDSL` writes the canonical form (statements grouped by kind, comments and unknown lines
last, `0.80` as `0.8`). Where the text is the source of truth, write edits back with `patchDSL`:

```ts
import { parseDSL, patchDSL } from "@miragon/wardley-dsl";

const map = parseDSL(fileText);
// … the user moves, renames, adds or deletes something …
const newText = patchDSL(fileText, editedMap);
```

`patchDSL(originalText, map)` keeps every untouched line exactly as written (comments, blank lines,
order, number formatting, unknown lines, line endings). It rewrites changed statements in place,
deletes removed ones with their links and evolve lines, updates references to renamed elements and
inserts new statements after the last one of their kind. Elements are matched by id, then by name.
The result always reads back as `serializeDSL(map)` would; when an edit cannot be patched safely it
falls back to that canonical text. It never throws.

### Ids in the document

The DSL writes no ids: the parser derives them from names (`cmp_cup_of_tea`), with `_2` for a
repeat. `readBackIds(map)` tells which id each element of `map` gets once `serializeDSL(map)` is read
back:

```ts
import { readBackIds } from "@miragon/wardley-dsl";

readBackIds(editedMap).get("shape_42"); // 'cmp_hot_water'
```

### Where the link addresses stand

`locateUrlAddresses(text)` lists every `url Name [address]` definition (none from comments) with its
address, 1-based `line` and the `start` / `end` offsets of the address, so an editor can replace just
that range:

```ts
import { locateUrlAddresses } from "@miragon/wardley-dsl";

locateUrlAddresses("title Shop\nurl Payment [details/payment.wmap]\n");
// [{ name: 'Payment', address: 'details/payment.wmap', line: 2, start: 13, end: 33 }]
```

### The notation, for a host without a canvas

`@miragon/wardley-dsl/notation` exports `wardleyNotation`, the `NotationDescriptor` of
[`@miragon/modeler-api`](../../../../packages/api/README.md#the-notation-descriptor) that
Confluence, the VS Code extension, the Orca plugin and agents read instead of the renderer: its
names, the `.wmap` and `.owm` suffixes, the themes the canvas draws in (light only), the Tea Shop
example and `withExampleInserted`, `newModelText`, the three-way merge of two edits (the map's
settings field by field, the elements by the id their name derives, dependencies and flows by their
ends; a conflict throws a `MergeConflictError`), the parser's findings as warnings with their
codes, and the outline (the anchors, the components by evolution stage, the dependencies).

```ts
import { wardleyNotation } from "@miragon/wardley-dsl/notation";

wardleyNotation.findings(text); // [{ code: "line-unreadable", severity: "warning", line, … }]
wardleyNotation.merge(lastSynced, external, draft); // the merged OWM text
```

Part of the [Wardley Maps Modeler](https://github.com/Miragon/modeler-suite/tree/main/modelers/wardley-maps) in the [Miragon modeler suite](https://github.com/Miragon/modeler-suite).

## Sponsor

We keep @miragon/wardley-dsl open source and maintain it between client projects. If your tool reads or writes OWM maps with it, we'd appreciate it if you give it a star on GitHub or [sponsor it](https://github.com/sponsors/Miragon).

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture.

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

MIT
