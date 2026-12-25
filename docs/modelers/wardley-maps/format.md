---
description: "The OWM syntax of Wardley Maps in .wmap and .owm files: coordinates, components, anchors, pipelines, evolve, links and every suffix, with a complete example."
---

# The OWM format for Wardley Maps

A Wardley Map is a plain text file in the OWM DSL of [onlinewardleymaps.com](https://onlinewardleymaps.com), saved as `.wmap` or `.owm`, which the [Wardley Maps modeler](/modelers/wardley-maps) reads and writes losslessly. One statement per line, indentation does not matter, and only a pipeline has a nested block.

## A complete map

```owm
title Coffee Subscription
// Sourcing review, spring workshop
anchor Coffee Drinker [0.95, 0.5]
component Monthly Box [0.84, 0.5]
component Roast Selection [0.68, 0.3] (build)
component Subscription Billing [0.6, 0.72] (buy)
component Roastery [0.45, 0.37] inertia
component Parcel Delivery [0.3, 0.82] (outsource)
note Our differentiator [0.74, 0.3] (color #0B7A55)
evolve Roastery 0.55 (outsource)
Coffee Drinker -> Monthly Box
Monthly Box -> Roast Selection
Monthly Box -> Subscription Billing
Monthly Box -> Parcel Delivery
Roast Selection -> Roastery
```

The modeler writes settings (`title` first), `url` lines, elements, pipelines, `evolve` lines, then links; the parser takes any order.

## Coordinates

Every element sits at `[visibility, maturity]`, **visibility first**: `[y, x]`. Both run from `0` to `1` (`0.35` or `.35`); a value outside is clamped, with a warning. Visibility `0` is the bottom, invisible to a user, `1` the top. Maturity runs left to right through four fixed stages, a boundary belonging to the stage on its right: Genesis `0` to `0.17`, Custom-Built to `0.4`, Product (+rental) to `0.7`, Commodity (+utility) to `1`.

## Map settings

A repeated setting replaces the earlier one, with a warning.

| Line                                                  | Sets                                               | Default                                      |
| ----------------------------------------------------- | -------------------------------------------------- | -------------------------------------------- |
| `title <text>`                                        | the title                                          | `Untitled Map`                               |
| `style wardley`, `handwritten`, `colour` or `dark`    | the style; the modeler draws all as `wardley`      | `wardley`                                    |
| `size [width, height]`                                | the plot in pixels, `480 × 320` to `5000 × 5000`   | `1080 × 680`                                 |
| `evolution <a>-><b>-><c>-><d>`                        | new stage names; the bands stay                    | Genesis, Custom-Built, Product, Commodity    |
| `y-axis <label>` or `y-axis <label>-><bottom>-><top>` | the vertical axis label, optionally its end labels | `Value Chain`, from `Invisible` to `Visible` |
| `annotations [visibility, maturity]`                  | the legend's position (kept, not drawn)            | none                                         |

## Elements

| Statement                                                   | Draws                                                                                         |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `anchor <Name> [v, m]`                                      | a user or customer                                                                            |
| `component <Name> [v, m]`                                   | a capability, as a circle                                                                     |
| `note <Text> [v, m]`                                        | free text, centred on its position                                                            |
| `annotation <n> [v, m] <text>`                              | a numbered marker; the position may be a list `[[v, m], …]`, `(color …)` follows it           |
| `pipeline <Name> [start, end]`                              | a dashed box over a maturity range                                                            |
| `evolve <Name> <maturity>`                                  | a dashed arrow to the component's future maturity; `<Name>-><New Name>` also gives a new name |
| `pioneers [v1, m1, v2, m2]`, `settlers …`, `townplanners …` | a team's region between two corners                                                           |
| `accelerator <Name> [v, m]`, `deaccelerator <Name> [v, m]`  | a market force that speeds evolution up or down                                               |
| `submap <Name> [v, m]`                                      | an element that stands for a map of its own                                                   |
| `url <Name> [<address>]`                                    | nothing: a named path or web address for `url(<Name>)`                                        |
| `line [[v, m], [v, m], …]`                                  | a freehand line; `(closed)` makes a shape, `(dashed)` or `(dotted)` the stroke                |

Links and `evolve` lines name an element exactly; a repeated name is read as `Name 2`, with a warning. A literal `\n` is a line break. The older forms `market <Name> [v, m]`, `ecosystem <Name> [v, m]` and `build`, `buy` or `outsource <Name>` (the sourcing of a component declared elsewhere) are written back as `component` lines.

## Suffixes

Suffixes follow the coordinates; before them, parentheses and words such as `inertia` are part of the name.

| Suffix                                | On                                        | Means                                                                     |
| ------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------- |
| `(build)`, `(buy)`, `(outsource)`     | component, pipeline child, `evolve`       | the sourcing, shown below the label                                       |
| `(market)`, `(ecosystem)`             | component, pipeline child                 | the market or ecosystem symbol; combine as `(market, buy)`                |
| `inertia`                             | component, pipeline child                 | resistance to change, a bar beside the circle                             |
| `(color #rrggbb)` or `(color <name>)` | every element                             | a hex value or CSS colour name instead of the notation's colour           |
| `label [dx, dy]`                      | anchor, component, pipeline child, evolve | the label's offset in pixels from its default place, right of the element |
| `url(<Name>)` or `url(https://…)`     | component, submap                         | a link through a `url` line, or straight to a web page                    |
| `(y <visibility>)`                    | pipeline                                  | the height when no component shares the pipeline's name                   |

The modeler writes them as `(market, ecosystem, buy) inertia (color …) label [dx, dy] url(…)`.

## Pipelines

A pipeline named like a component belongs to it and takes its height. Its block lists its components, each with its maturity only:

```owm
title Tea Shop
component Kettle [0.43, 0.6]
pipeline Kettle [0.25, 0.92]
{
  component Campfire Kettle [0.3]
  component Electric Kettle [0.82] (buy)
}
```

A pipeline without a component of its name needs `(y <visibility>)`, and one without a range or a block is not drawn.

## Links

```text
From -> To                 From needs To
From -> To; why            with a label at the middle of the line
From +> To                 a flow from From to To
From +<> To                a flow in both directions
From +< To                 a flow from To to From
From +'£5'> To             a flow with a value
```

Write the higher element first. Anchors, components, pipeline children, accelerators, submaps and standalone pipelines can be ends of a link. Each line is one link: `A -> B -> C` is no chain.

## Every statement in one map

Everything the first example leaves out:

```owm
title Tea Shop
evolution Uncharted->Emerging->Good->Best
anchor Business [0.95, 0.63]
anchor Public [0.95, 0.78]
component Cup of Tea [0.79, 0.61] label [-85, -9]
component Tea [0.63, 0.81]
component Hot Water [0.52, 0.8]
component Kettle [0.43, 0.35] (buy) inertia
component Power [0.1, 0.7] (outsource)
note Standard supply [0.2, 0.75]
annotation 1 [0.48, 0.71] Hot water is a commodity
pioneers [0.98, 0.05, 0.75, 0.25]
accelerator Open Standards [0.35, 0.55]
submap Supply Chain [0.3, 0.9] (color #335DE5)
line [[0.6, 0.2], [0.6, 0.45], [0.35, 0.45]] (dashed)
pipeline Brewing [0.5, 0.85] (y 0.7)
evolve Kettle->Electric Kettle 0.62
Business -> Cup of Tea
Public -> Cup of Tea
Cup of Tea -> Tea
Cup of Tea -> Hot Water; needs boiling
Hot Water -> Kettle
Kettle -> Power
Business +'£1.50'> Public
Tea +> Supply Chain
Open Standards +<> Kettle
```

## Links between maps

```owm
title Online Grocery
url Fulfilment URL [details/fulfilment.wmap]
anchor Household [0.95, 0.4]
component Fulfilment [0.6, 0.35] (build) url(Fulfilment URL)
Household -> Fulfilment
```

An address without a scheme is a path from the map's folder.

## What a round trip keeps

The modeler writes back only what changed: comments (`// …` and `/* … */`, not drawn), blank lines, order, number notation and unknown lines stay as written. A changed statement is rewritten in place, a new one follows the last of its kind, and a rename reaches its links and `evolve` line.

The parser never rejects a file: a line it cannot use, such as a link to a missing name, stays in the file, undrawn, with a warning. `[maturity, visibility]` gives no warning, just a mirrored map.

## Where the rules come from

- The [`owm-dsl` skill](../../../modelers/wardley-maps/plugins/wardley-maps-modeler/skills/owm-dsl/SKILL.md) of the Claude Code plugin, with the full grammar and every warning in [`grammar.md`](../../../modelers/wardley-maps/plugins/wardley-maps-modeler/skills/owm-dsl/references/grammar.md).
- The npm package [`@miragon/wardley-dsl`](https://www.npmjs.com/package/@miragon/wardley-dsl), which parses and writes the format.
- The [examples](/examples#wardley-maps-a-tea-shop): the tea shop map, as a file you can open.
