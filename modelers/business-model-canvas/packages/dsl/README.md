# @miragon/business-model-canvas-dsl

Reads and writes the `.bmc` file of the [Business Model Canvas Modeler](../../README.md),
losslessly. Private to the suite: bundled into the modeler's apps from source, not published to
npm.

```ts
import {
  newModelText,
  parseText,
  readText,
  serializeText,
} from "@miragon/business-model-canvas-dsl";

const { document, diagnostics } = parseText(text); // never throws; errors are diagnostics
const canvas = readText(text).document; // throws when the text has an error
const canonical = serializeText(canvas); // a fixpoint of parseText
const fresh = newModelText("Miragon"); // a new, empty canvas, as serializeText writes it
```

`newModelText(title)` puts the title on one line (each run of white space and control characters
one space, the ends trimmed); a blank title is no title, and a canvas without one is an empty
text.

A `.bmc` file is YAML: `version: 1`, a `canvas` with the title and the notes on the canvas as a
whole, and one field per building block with its `items` (the stickies) and `notes`. Every field,
every diagnostic and the canonical form are in the
[`bmc-dsl` skill](../../plugins/business-model-canvas-modeler/skills/bmc-dsl/SKILL.md), the one
reference of the format; `test/skills.sync.test.ts` parses each of its examples.

Each entry of `diagnostics` has a `code` (`<subject>-<problem>`, such as `item-id-duplicate`: it
stays, the message may be reworded), a `severity`, its place as a path into the file (`JsonPath`, shown
by `describeDiagnostic` as `channels.items[2].id: …`) and its `range` in the text (offsets, the end
excluded). An error makes the text invalid; a warning keeps it open. A text reports a hundred
findings at most, and one longer than `MAX_TEXT_LENGTH` (1,048,576 characters) is an error. The
VS Code extension marks the `range` in the Problems view.

## The notation (`./notation`)

`@miragon/business-model-canvas-dsl/notation` exports `businessModelCanvasNotation`, the
`NotationDescriptor` of `@miragon/modeler-api`: what the hosts know of the canvas without drawing
it. Its names and `.bmc`, the themes, the example (`example/miragon.bmc`) and `withExampleInserted`,
`newModelText`, the three-way merge of two edits (`merge`), the parser's findings with their codes
and ranges, and the outline (the nine blocks with their stickies). The renderer, the web app, the
VS Code extension, the Orca plugin and the Confluence app read it there; its unit tests run the
contract's notation and merge kits.
