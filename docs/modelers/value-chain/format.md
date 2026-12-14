---
description: "The value chain JSON format of .vc and .vc.json files: steps, organisational units, the three connection types, every field and the rules a file must follow, with a complete example."
---

# The JSON format for value chains

A value chain is a JSON file, saved as `.vc` or `.vc.json`, which the [Value Chain modeler](/modelers/value-chain) reads and writes. It holds a list of elements, the steps and organisational units, and a list of connections between them.

## A complete value chain

```vc
{
  "connections": [
    {
      "connectionType": "assignment",
      "id": "assign-1",
      "source": "step-assemble",
      "target": "org-production",
      "waypoints": [
        {
          "x": 400,
          "y": 240
        },
        {
          "x": 400,
          "y": 280
        }
      ]
    },
    {
      "connectionType": "hierarchy",
      "id": "hier-1",
      "source": "step-produce",
      "target": "step-assemble",
      "waypoints": [
        {
          "x": 300,
          "y": 140
        },
        {
          "x": 300,
          "y": 210
        },
        {
          "x": 350,
          "y": 210
        }
      ]
    },
    {
      "connectionType": "sequence",
      "id": "seq-1",
      "source": "step-order",
      "target": "step-produce",
      "waypoints": [
        {
          "x": 200,
          "y": 110
        },
        {
          "x": 250,
          "y": 110
        }
      ]
    }
  ],
  "elements": [
    {
      "bounds": {
        "height": 60,
        "width": 130,
        "x": 335,
        "y": 280
      },
      "elementType": "orgUnit",
      "id": "org-production",
      "name": "Production"
    },
    {
      "bounds": {
        "height": 60,
        "width": 160,
        "x": 320,
        "y": 180
      },
      "elementType": "step",
      "id": "step-assemble",
      "name": "Assemble"
    },
    {
      "bounds": {
        "height": 60,
        "width": 160,
        "x": 40,
        "y": 80
      },
      "elementType": "step",
      "id": "step-order",
      "name": "Take Order"
    },
    {
      "bounds": {
        "height": 60,
        "width": 160,
        "x": 220,
        "y": 80
      },
      "elementType": "step",
      "id": "step-produce",
      "name": "Produce"
    }
  ],
  "meta": {
    "name": "Order to Delivery"
  },
  "schemaVersion": 1
}
```

"Take Order" is the predecessor of "Produce", "Assemble" is a sub-step of "Produce", and the organisational unit "Production" is responsible for it.

## The document

Every field is required.

| Field           | Holds                                                  |
| --------------- | ------------------------------------------------------ |
| `schemaVersion` | `1`, the only version so far                           |
| `meta`          | the diagram's name, as `{ "name": "…" }`; may be empty |
| `elements`      | the [steps and organisational units](#elements)        |
| `connections`   | the [connections](#connections) between elements       |

A higher `schemaVersion` than the modeler knows is refused. The smallest valid file is an empty diagram:

```vc
{
  "connections": [],
  "elements": [],
  "meta": {
    "name": "New value chain"
  },
  "schemaVersion": 1
}
```

## Elements

| Field         | Required | Holds                                                                               |
| ------------- | -------- | ----------------------------------------------------------------------------------- |
| `id`          | yes      | a unique [id](#ids), which connections refer to                                     |
| `elementType` | yes      | `step` or `orgUnit`                                                                 |
| `name`        | yes      | the label drawn in the shape; may be empty                                          |
| `bounds`      | yes      | exactly `x`, `y`, `width` and `height`: the top-left corner in pixels, and the size |
| `color`       | no       | the shape's fill, a CSS colour                                                      |
| `link`        | no       | on a step only: a reference to a more detailed model                                |

| `elementType` | Draws                                 | Default size |
| ------------- | ------------------------------------- | ------------ |
| `step`        | a step, as a chevron pointing right   | 160 × 60     |
| `orgUnit`     | an organisational unit, as an ellipse | 130 × 60     |

`x` grows to the right and `y` downwards; `width` and `height` are at least `1`, and the canvas resizes no shape below 80 × 40.

Without `color`, a shape has the notation's default fill; with it, the label turns black or white, whichever contrasts more. The colour picker writes `#335DE5` (blue), `#00E676` (green), `#F9F7F7` (gray), `#1D1D1D` (black), `#FFFFFF` (white), `#FFB000` (amber) and `#CD1839` (red), and any other CSS colour is drawn too.

The canvas does not show `link`, but the modeler keeps it through every edit and copy, so a tool of your own can use it to drill down from a step into its process. On an organisational unit, `link` is one of [your own fields](#fields-of-your-own).

## Connections

Every field is required.

| Field            | Holds                                                                   |
| ---------------- | ----------------------------------------------------------------------- |
| `id`             | a unique [id](#ids)                                                     |
| `connectionType` | `sequence`, `hierarchy` or `assignment`                                 |
| `source`         | the id of the element the connection starts at                          |
| `target`         | the id of the element it ends at, not the `source`                      |
| `waypoints`      | at least two points from `source` to `target`, each exactly `x` and `y` |

| `connectionType` | Means                                               | Connects                                                | Drawn as                    |
| ---------------- | --------------------------------------------------- | ------------------------------------------------------- | --------------------------- |
| `sequence`       | `source` is the predecessor of `target`             | a step with a step                                      | a dashed line with an arrow |
| `hierarchy`      | `target` is a sub-step of `source`                  | a step with a step                                      | a solid line with an arrow  |
| `assignment`     | the organisational unit is responsible for the step | a step with an organisational unit, in either direction | a plain solid line          |

Any other pair makes the file invalid.

## Ids

An id is a non-empty string, unique across elements and connections together; `vc-root` is reserved. The modeler gives what you draw a random id; readable ids such as `step-produce` make a hand-written file easier to follow.

## Fields of your own

The document, `meta`, every element and every connection may carry keys the format does not define, such as `x-owner` and `x-reviewed` here:

```vc
{
  "connections": [
    {
      "connectionType": "assignment",
      "id": "assign-1",
      "source": "org-sales",
      "target": "step-sell",
      "waypoints": [
        {
          "x": 120,
          "y": 180
        },
        {
          "x": 120,
          "y": 140
        }
      ]
    }
  ],
  "elements": [
    {
      "bounds": {
        "height": 60,
        "width": 130,
        "x": 55,
        "y": 180
      },
      "elementType": "orgUnit",
      "id": "org-sales",
      "name": "Sales Team"
    },
    {
      "bounds": {
        "height": 60,
        "width": 160,
        "x": 40,
        "y": 80
      },
      "color": "#335DE5",
      "elementType": "step",
      "id": "step-sell",
      "link": "sales-detail",
      "name": "Sell",
      "x-owner": "Head of Sales"
    }
  ],
  "meta": {
    "name": "Sales",
    "x-reviewed": "2026-11-30"
  },
  "schemaVersion": 1
}
```

The modeler writes their values back unchanged. `bounds` and waypoints are the exception: an extra key there makes the file invalid.

## What a round trip keeps

A file you write may use any order and formatting. In VS Code and in Orca, the modeler keeps your text until you change the diagram on the canvas; then, and always in the web app, it writes the canonical form:

- every object's keys in alphabetical order, your own included;
- elements and connections sorted by id, character by character, so `Z` comes before `a`;
- the numbers of `bounds` and waypoints rounded to three decimals;
- two spaces of indentation and a line break at the end.

The file is strict JSON, and a blank file opens as an empty diagram. An invalid file, such as one with a connection to an unknown id or a repeated id, does not open, and VS Code shows each finding in its Problems view.

## Where the rules come from

- The [schema](../../../modelers/value-chain/packages/schema-model/src/schema.ts) and the [validation and serialization](../../../modelers/value-chain/packages/schema-model/src/serialize.ts) in the schema model package.
- The npm package [`@miragon/value-chain-schema-model`](https://www.npmjs.com/package/@miragon/value-chain-schema-model).
- The [examples](/examples#value-chain-porters-value-chain): Porter's value chain, as a file you can open.
