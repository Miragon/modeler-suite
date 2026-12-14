---
description: "The .bmc file format of the Business Model Canvas: a YAML map with the canvas title, the nine building blocks, their stickies, tape colours and notes, with a complete example."
---

# The .bmc format for the Business Model Canvas

A Business Model Canvas is a YAML file saved as `.bmc`. The [Business Model Canvas modeler](/modelers/business-model-canvas) draws it as the canvas and writes every edit back into the file.

The file is one YAML map: the format `version`, the `canvas`, and one field per building block with a list of `items`, the stickies. There are no coordinates: the order of a list is the order on the canvas.

## A complete canvas

```bmc
version: 1
canvas:
  title: Neighbourhood bike repair
  notes:
    - text: "Risk: the companies make up most of the revenue"
customer-segments:
  items:
    - id: commuters
      text: Commuters who ride every day
      color: sky
    - id: companies
      text: Companies with a bike fleet
      color: peach
value-propositions:
  items:
    - id: same-day
      text: Repaired the same day
      color: sky
    - id: fleet-service
      text: Monthly service of the whole fleet
      color: peach
      notes:
        - text: "Assumption: a fleet of ten bikes pays for the visit"
channels:
  items:
    - id: workshop
      text: Workshop next to the station
    - id: van
      text: Service van
      color: peach
customer-relationships:
  items:
    - id: walk-in
      text: Walk in, no appointment
      color: sky
revenue-streams:
  items:
    - id: repairs
      text: Repairs paid at the counter
      color: sky
    - id: contracts
      text: "Service contracts: billed monthly"
      color: peach
key-resources:
  items:
    - id: mechanics
      text: Trained mechanics
key-activities:
  items:
    - id: repairing
      text: Repairing bikes
key-partners:
  items:
    - id: wholesaler
      text: Parts wholesaler
cost-structure:
  items:
    - id: rent
      text: Rent of the workshop
    - id: wages
      text: Wages
  notes:
    - text: Wages are most of the costs
```

The modeler writes `version`, `canvas`, then the blocks in the [order below](#building-blocks); it reads them in any order.

## The root

| Field     | Value                                             |
| --------- | ------------------------------------------------- |
| `version` | the number `1`, always written                    |
| `canvas`  | the canvas as a whole, see below                  |
| block id  | one of the nine building blocks, see below        |
| other     | kept and written after the blocks, with a warning |

A blank file is an empty canvas. Another `version`, also `"1"` as text, is an error.

## The canvas

| Field     | Value                                                               | Without it        |
| --------- | ------------------------------------------------------------------- | ----------------- |
| `title`   | text above the canvas                                               | `Untitled canvas` |
| `columns` | `2`, `3` or `4`: stickies side by side in each block of the top row | `2`               |
| `notes`   | [notes](#notes) on the canvas as a whole                            | no notes          |

Any other `columns` value, also `"3"` as text, is an error. The modeler writes `2` by leaving the field out.

## Building blocks

The nine blocks, in the order the modeler writes them, are `customer-segments`, `value-propositions`, `channels`, `customer-relationships`, `revenue-streams`, `key-resources`, `key-activities`, `key-partners` and `cost-structure`. Each may be missing; the canvas always draws all nine.

A block is a map with the optional `items`, the stickies, and `notes`, the block's own; an empty block is `{}`. Another field of a block is kept but not drawn, with a warning.

## Stickies

Each entry of `items` is one sticky; stickies flow left to right, row by row, in the order of the list.

| Field   | Value                                                                   | Meaning                                              |
| ------- | ----------------------------------------------------------------------- | ---------------------------------------------------- |
| `id`    | required: letters, digits, `-` and `_`, starting with a letter or digit | the sticky's stable id, unique in the file           |
| `text`  | required: text                                                          | what the sticky says                                 |
| `color` | a palette name, `"#RGB"` or `"#RRGGBB"`                                 | the tape across the sticky's top edge                |
| `notes` | a list of [notes](#notes)                                               | remarks on this sticky                               |
| other   | any value                                                               | kept, written after the known fields, sorted by name |

Choose short ids from the meaning, such as `same-day`: an id stays when the text changes, so an edit merged from elsewhere still finds its sticky. The canvas generates ids such as `sticky_k3x9q2mf`. A missing `id` or `text`, an id with other characters and a duplicate id are errors.

## Colours

The palette: `sky`, `peach`, `lagoon`, `lilac`, `sun`, `rose`, `clay` and `mint`. A hex colour needs quotes, `color: "#F6C8B8"`: unquoted, the `#` starts a YAML comment, and the sticky has no colour, with a warning. Any other value is kept, with a warning. Without a valid `color`, the tape is plain grey.

## Notes

A note is a map with a `text`. It belongs to the sticky, the block or the `canvas` that holds its `notes` list. Every note looks alike, so let its text say what it is, such as `"Assumption: …"`. A note without a text is an error; its other fields are kept.

## Texts and quotes

Most texts need no quotes. Put a text in double quotes when it:

- holds `: ` or ` #`, or ends with `:`, such as `"Shop #1"`;
- starts with `#`, `- `, a bracket, a brace, a quote or another YAML symbol such as `*`, `&`, `!`, `|` or `>`;
- is `null`, `true`, `false`, a number or empty, or starts or ends with a space.

Inside quotes, `\"` is a quote and `\\` a backslash. A text with line breaks is a `|-` block, its lines indented two spaces further.

```bmc
version: 1
canvas:
  title: "2027"
  columns: 3
customer-segments:
  items:
    - id: shop-1
      text: "Shop #1"
      color: "#F6C8B8"
    - id: weekend
      text: |-
        Weekend riders
        in summer
      x-owner: sales
```

## What a round trip keeps

The modeler writes the whole file in one canonical form: two spaces of indentation, one field per line, quotes only where YAML needs them, a final line break, the known fields in a fixed order (an item: `id`, `text`, `color`, `notes`) and the unknown ones after them, sorted by name. Empty lists are left out. A canonical file reads and writes back to the same text.

- **Kept:** the order of the stickies and of the notes, and every unknown field with its value.
- **Rewritten:** the order of blocks and fields, spacing and quotes. A file in another form, also JSON, opens unchanged; the first edit writes it canonically.
- **Lost:** `#` comments, each with a warning. Write a remark as a note instead.

An error keeps the file from opening until it is fixed: text that is no YAML, a root that is no map, a key written twice in one map, a missing `id` or `text`, and YAML anchors, aliases and tags. A warning leaves the file open. Unknown fields inside `canvas`, an item or a note give no warning: a typo such as `colour: sky` is kept, and the sticky has no colour.

## Where the rules come from

- The [`bmc-dsl` skill](../../../modelers/business-model-canvas/plugins/business-model-canvas-modeler/skills/bmc-dsl/SKILL.md) of the Claude Code plugin, with every diagnostic and the canonical form in full.
- The [examples](/examples#business-model-canvas-the-miragon-modeler-suite): the business model of this suite, as a file you can open.
