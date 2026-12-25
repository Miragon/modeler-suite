---
description: "The syntax of Event Storming boards in .storm files: stickies, notes, drawings, arrows, coordinates, ids and every suffix, with a complete example."
---

# The .storm format for Event Storming

An Event Storming board is a plain text file saved as `.storm` (the web app also opens `.txt`), which the [Event Storming modeler](/modelers/event-storming) reads and writes: edit the board or the text, and the other side follows. One statement per line, no nesting: settings, element declarations and arrows. The parser tells a declaration from an arrow by its coordinates, so labels may contain spaces, punctuation and parentheses.

## A complete board

```storm
title Table Booking
level design
actor Guest [80, 300]
command Book Table [250, 300]
aggregate Reservation [460, 290] (id agg_reservation_book)
event Table Booked [680, 300]
policy When table booked, send confirmation [900, 290]
command Send Confirmation [1120, 300]
aggregate Reservation [1340, 290] (id agg_reservation_confirm)
event Confirmation Sent [1560, 300]
readmodel Free Tables [250, 120]
external Mail Service [1340, 520]
hotspot What if the guest never shows up? [700, 275] (on Table Booked)
note Design level: one evening service [80, 80]
Guest -> Book Table
Free Tables -> Book Table
Book Table -> #agg_reservation_book
#agg_reservation_book -> Table Booked
Table Booked -> When table booked, send confirmation
When table booked, send confirmation -> Send Confirmation
Send Confirmation -> #agg_reservation_confirm
#agg_reservation_confirm -> Confirmation Sent
Send Confirmation -> Mail Service; async
```

The modeler writes `title`, `style` and `level`, then elements, then arrows. The parser takes any order and resolves arrows and pins after the whole file.

## Coordinates

Every element sits at `[x, y]`, **x first**: its centre in board pixels, on a board without edges. A declaration without coordinates sits at `[0, 0]`.

## Board settings

Write each setting once, anywhere in the file; a later line replaces an earlier one.

| Line                                       | Sets                             | Default          |
| ------------------------------------------ | -------------------------------- | ---------------- |
| `title <text>`                             | the title                        | `Untitled Board` |
| `style classic` or `style dark`            | a style, kept but drawn the same | none             |
| `level big-picture`, `process` or `design` | the workshop level               | as `design`      |

The level only decides which stickies the modeler offers to add; every keyword is read on every level.

## Stickies

| Keyword     | Sticky                    | Box (w × h) |
| ----------- | ------------------------- | ----------- |
| `event`     | domain event, orange      | 130 × 90    |
| `command`   | command, blue             | 130 × 90    |
| `actor`     | actor, small light yellow | 100 × 65    |
| `aggregate` | aggregate, yellow         | 180 × 110   |
| `policy`    | policy, purple            | 180 × 110   |
| `readmodel` | read model, green         | 130 × 90    |
| `external`  | external system, pink     | 180 × 110   |
| `hotspot`   | hotspot, red              | 130 × 90    |

The label is everything between the keyword and the coordinates. A literal `\n` is a line break.

## Notes and drawings

```storm
title Refund Questions
event Payment Refunded [300, 300] (color #FFD8A8)
note Ask finance about **partial refunds**\n- per item\n- per order [300, 480] (size 240x120) (align center middle)
line [[180, 230], [420, 230], [420, 370], [180, 370]] (closed) (dashed) (color crimson)
```

A `note` is free text in a grey box of at least 180 × 110 that grows with its text; it shows `**bold**`, `*italic*`, `***bold italic***` and `- ` bullets. A `line` is a freehand drawing through two or more points in board pixels.

## Suffixes

Suffixes follow the coordinates; before them, parentheses are part of the label: `command Retry (manual) [400, 300]`.

| Suffix                                | On                         | Means                                                         | Default                |
| ------------------------------------- | -------------------------- | ------------------------------------------------------------- | ---------------------- |
| `(color #rrggbb)` or `(color <name>)` | every element              | a hex value of 3 to 8 digits or a CSS colour name             | its kind's colour      |
| `(id <id>)`                           | every element              | letters, digits, `_` and `-`                                  | derived from the label |
| `(on <Host>)`                         | `actor`, `hotspot`, `note` | the host sticky it moves with, by label or `#id`              | not pinned             |
| `(size <w>x<h>)`                      | `note`                     | the box size in pixels                                        | grows with the text    |
| `(align <h> <v>)`                     | `note`                     | `left`, `center` or `right`, then `top`, `middle` or `bottom` | `left top`             |
| `(closed)`                            | `line`                     | joins the last point to the first                             | open                   |
| `(dashed)` or `(dotted)`              | `line`                     | the stroke                                                    | solid                  |

A host is an `event`, `command`, `aggregate`, `policy`, `readmodel` or `external`; a pinned element keeps its own coordinates. `(on …)` comes last, as the host's label runs to the last `)` of the line. The modeler writes `(color …) (id …) (size …) (align …) (on …)`, and `(closed) (dashed) (color …) (id …)` on a drawing.

## Arrows

```text
From -> To                 From leads to To
From -> To; async          with a label on the arrow
#agg_order -> To           an end named by its id
```

An arrow connects two stickies, named by their exact label or `#id`; notes and drawings cannot be ends. It splits at the first `->`, and the label runs from the first `;` to the end of the line.

## Repeated stickies and ids

A label may repeat, as `Reservation` does above. A plain label in an arrow or pin names the **first** sticky with it: give repeated stickies an `(id …)` and name them as `#id`. `#` always means an id.

Without `(id …)`, the id is a prefix, `_` and the label in lower case, each run of spaces and punctuation one `_`: `#event_table_booked` names `event Table Booked`. The prefixes are `event`, `cmd`, `actor`, `agg`, `policy`, `read`, `ext`, `hot`, `note` and `draw`; a drawing's id is `draw_line`. A second element with the same derived id gets `_2`, then `_3`.

## What a round trip keeps

The parser never rejects a file: a line it cannot read, or an arrow to a missing label, stays in the file, undrawn, with a warning. A misspelt keyword (`evnt Order Placed [12, 40]`) gets no warning.

An edit on the canvas rewrites the whole file. Everything on the board survives, but the first save:

- drops blank lines and `(align left top)`;
- moves comments (`// …`, `/* … */`) and unread lines to the end;
- writes a missing `[x, y]` as `[0, 0]` and rounds coordinates to three decimals;
- writes `(id …)` only where the derived id would not return it: repeated labels, elements created on the canvas (random ids such as `event_k3x9q2ab`) and renamed ones;
- writes an arrow to a repeated label with `#id`;
- turns `->` in a sticky's label into `→`, and `//` and `/*` in any text into `∕∕` and `∕*`.

Saving that file again changes nothing.

## Where the rules come from

- The [`storm-dsl` skill](../../../modelers/event-storming/plugins/event-storming-modeler/skills/storm-dsl/SKILL.md) of the Claude Code plugin, with the full grammar and every warning in [`grammar.md`](../../../modelers/event-storming/plugins/event-storming-modeler/skills/storm-dsl/references/grammar.md).
- The npm package [`@miragon/event-storming-dsl`](https://www.npmjs.com/package/@miragon/event-storming-dsl), which parses and writes the format.
- The [examples](/examples#event-storming-an-order-checkout): the order checkout board, as a file you can open.
