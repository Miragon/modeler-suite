# @miragon/business-model-canvas-schema-model

The DOM-free core of the [Business Model Canvas Modeler](../../README.md): the document model of a
`.bmc` file, its validation, the pure edits the canvas makes, the layout of the nine blocks and the
tape colours. Private to the suite: it is bundled into the modeler's apps from source and not
published to npm.

| Export                                                   | Purpose                                                                                                                                                                                   |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BusinessModelCanvas`                                    | `BusinessModelCanvas.of(document)`: reads title, columns, blocks, stickies and notes, lays itself out, and makes a changed canvas with its `with…` methods; `.document` hands the data on |
| `CanvasDocument`, `Block`, `Sticky`, `Note`, …           | The read-only data: canvas fields and notes, the blocks with their stickies and notes, other fields                                                                                       |
| `BLOCK_IDS`, `BLOCK_TITLES`, `METHOD_ORDER`, `blockIdOf` | The nine blocks in reading order, their titles, the order a new block is inserted in, the block a field names                                                                             |
| `validateDocument(input)`                                | Zod schema plus duplicate and unusable sticky ids; throws with every finding                                                                                                              |
| `blockAt`, `slotAt`, `neighbourBlock`, …                 | Where a drop lands and which block lies beside another in the layout                                                                                                                      |
| `TAPE_COLORS`, `isKnownColor`, `tapeColor`, …            | The tape palette by name and the tape a sticky's `color` shows                                                                                                                            |
| `StickyId`                                               | What an id may look like: `StickyId.parse(text)`                                                                                                                                          |

Plain TypeScript with no diagram-js and no DOM: Oxlint and dependency-cruiser keep it so.
