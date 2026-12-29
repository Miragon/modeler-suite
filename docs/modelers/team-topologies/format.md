---
description: "The Team Topologies JSON format of .tt and .ttm.json files: teams, interaction modes, flows of change, annotations, their fields and defaults, with complete examples."
---

# The .tt format for Team Topologies

A Team Topologies diagram is one JSON document, saved as `.tt` or `.ttm.json`, which the [Team Topologies modeler](/modelers/team-topologies) reads and writes. An editable picture, `*.tt.png`, carries the same document inside a PNG.

The notation is spatial: an interaction is a shape placed over the gap between two teams, so the file has no source or target.

## A complete diagram

A platform team offers its CI/CD as a service to a stream-aligned team, below a flow of change, with a note on the platform:

```tt
{
  "version": 3,
  "title": "Bookshop team topology",
  "nodes": [
    {
      "id": "team_checkout",
      "type": "stream-aligned",
      "label": "Checkout",
      "position": {
        "x": 220,
        "y": 150
      },
      "size": {
        "width": 600,
        "height": 96
      },
      "description": "Owns ordering and payment end to end."
    },
    {
      "id": "team_platform",
      "type": "platform",
      "label": "Cloud Platform",
      "position": {
        "x": 220,
        "y": 300
      },
      "size": {
        "width": 600,
        "height": 110
      }
    }
  ],
  "interactions": [
    {
      "id": "int_platform_checkout",
      "mode": "x-as-a-service",
      "position": {
        "x": 476,
        "y": 234
      },
      "size": {
        "width": 88,
        "height": 78
      },
      "label": "CI/CD"
    }
  ],
  "flows": [
    {
      "id": "flow_main",
      "position": {
        "x": 220,
        "y": 40
      },
      "size": {
        "width": 600,
        "height": 56
      },
      "label": "Flow of change"
    }
  ],
  "annotations": [
    {
      "id": "ann_platform_scope",
      "text": "Runtime, pipelines and monitoring as self-service",
      "position": {
        "x": 844,
        "y": 300
      },
      "size": {
        "width": 200,
        "height": 64
      },
      "attachedTo": "team_platform"
    }
  ]
}
```

## The document

| Key            | Holds                                   | Without it               |
| -------------- | --------------------------------------- | ------------------------ |
| `version`      | the format version, `3`                 | read as `3`              |
| `title`        | the diagram's name                      | `Untitled team topology` |
| `nodes`        | the [teams](#teams)                     | empty                    |
| `interactions` | the [interactions](#interactions)       | empty                    |
| `flows`        | the [flows of change](#flows-of-change) | empty                    |
| `annotations`  | the [text notes](#annotations)          | empty                    |

An older file is upgraded when it opens; the interaction lines of version 1 are dropped.

Every element of the four lists has an [`id`](#ids), a `position` `{ "x", "y" }`, its top-left corner in pixels with `y` growing downwards, and a `size` `{ "width", "height" }` above `0`. Nothing nests: moving a team in the file does not move the interactions on its edges. A larger team shape shows a higher cognitive load. A line break in a label or a text is `\n`.

## Teams

Each entry of `nodes` is a team.

| Field            | Required | Value                                                  |
| ---------------- | -------- | ------------------------------------------------------ |
| `type`           | yes      | one of the four team types below                       |
| `label`          | yes      | the team's name; may be `""`                           |
| `description`    | no       | the team's purpose, not drawn                          |
| `fill`, `stroke` | no       | a [colour](#colours) for the shape and for its outline |

| `type`                  | Shape                        | Default size | Canvas minimum |
| ----------------------- | ---------------------------- | ------------ | -------------- |
| `stream-aligned`        | horizontal rounded rectangle | 240 × 96     | 140 × 64       |
| `enabling`              | vertical rounded rectangle   | 120 × 200    | 80 × 120       |
| `complicated-subsystem` | octagon                      | 170 × 150    | 110 × 100      |
| `platform`              | square-cornered rectangle    | 380 × 130    | 200 × 90       |

## Interactions

| Field            | Required | Value                                                  |
| ---------------- | -------- | ------------------------------------------------------ |
| `mode`           | yes      | one of the three modes below                           |
| `label`          | no       | what the teams share, such as `fraud rules`            |
| `fill`, `stroke` | no       | a [colour](#colours) for the shape and for its outline |

| `mode`           | Shape         | Default size | Canvas minimum |
| ---------------- | ------------- | ------------ | -------------- |
| `collaboration`  | parallelogram | 112 × 72     | 60 × 44        |
| `x-as-a-service` | triangle      | 88 × 78      | 54 × 48        |
| `facilitating`   | circle        | 84 × 84      | 48 × 48        |

An interaction relates the two teams its box overlaps: place it on the gap between them, overlapping each by about 10 to 20 pixels. A team drawn around another one under the interaction does not count, and an interaction that touches no team but lies in the gap between two facing ones relates those two. The X-as-a-Service triangle points up and cannot be turned, so the provider sits below the consumer, as the platform does in the [complete diagram](#a-complete-diagram).

An enabling team facilitates Checkout from the left, and Checkout collaborates with a complicated-subsystem team on its right:

```tt
{
  "version": 3,
  "title": "Checkout and its helpers",
  "nodes": [
    {
      "id": "team_checkout",
      "type": "stream-aligned",
      "label": "Checkout",
      "position": {
        "x": 220,
        "y": 150
      },
      "size": {
        "width": 600,
        "height": 96
      }
    },
    {
      "id": "team_fraud",
      "type": "complicated-subsystem",
      "label": "Fraud Detection",
      "position": {
        "x": 880,
        "y": 123
      },
      "size": {
        "width": 170,
        "height": 150
      }
    },
    {
      "id": "team_security",
      "type": "enabling",
      "label": "Security Enablement",
      "position": {
        "x": 40,
        "y": 138
      },
      "size": {
        "width": 120,
        "height": 120
      }
    }
  ],
  "interactions": [
    {
      "id": "int_checkout_fraud",
      "mode": "collaboration",
      "position": {
        "x": 794,
        "y": 162
      },
      "size": {
        "width": 112,
        "height": 72
      },
      "label": "fraud rules"
    },
    {
      "id": "int_security_checkout",
      "mode": "facilitating",
      "position": {
        "x": 148,
        "y": 156
      },
      "size": {
        "width": 84,
        "height": 84
      }
    }
  ],
  "flows": []
}
```

## Flows of change

Each entry of `flows` is a dashed arrow pointing right: the direction in which change flows through the teams. Its optional `label` is the text on the arrow. Default size 520 × 64, canvas minimum 160 × 36; no colour fields.

## Annotations

Each entry of `annotations` is a free-text note in its required `text`, drawn with a bracket on its left. Default size 200 × 64, canvas minimum 60 × 30; no colour fields. An optional `attachedTo` names a team, an interaction or a flow and draws a dashed connector to it; if it names none of these, the file still opens, without the connector.

## Ids

An id is any non-empty string, unique across all four lists; `tt-root` and `assoc_<annotation id>` are reserved. Ids that say what they name, such as `team_checkout`, keep diffs small, since a save sorts every list by id.

## Colours

Each team type and interaction mode has the fixed colours of the official [shape templates](https://github.com/TeamTopologies/Team-Shape-Templates), which the file never carries. `fill` and `stroke` override them for one element as `#rgb` or `#rrggbb`; a colour name makes the file invalid.

## What a round trip keeps

The modeler writes one canonical form, so the same diagram always gives the same bytes:

- The document's keys in the order of the table above; an element's as `id`, its required keys, `position`, `size`, its optional keys, `fill` and `stroke` last.
- Every list sorted by `id`, every number rounded to two decimals.
- Empty optional fields and an empty `annotations` list left out.
- Two spaces of indentation and a line break at the end.

A key the modeler does not know, such as `"x-vendor"`, stays in the file, sorted by name after the known keys, with its own keys sorted too.

Opening a file changes nothing in it; the first edit on the canvas rewrites the whole document in canonical form, as both examples here already are.

The file is strict JSON. One invalid value, such as an unknown team type or a repeated id, keeps the whole diagram from opening, and VS Code lists every problem in its Problems view. An empty file opens as an empty diagram.

## Where the rules come from

- The [`tt-format` skill](../../../modelers/team-topologies/plugins/team-topologies-modeler/skills/tt-format/SKILL.md) of the Claude Code plugin, with the layout grid in [`layout.md`](../../../modelers/team-topologies/plugins/team-topologies-modeler/skills/tt-format/references/layout.md) and a [checker](../../../modelers/team-topologies/plugins/team-topologies-modeler/skills/tt-format/scripts/check.mjs) that validates a file and writes its canonical form.
- The schema in [`schema.ts`](../../../modelers/team-topologies/packages/schema-model/src/schema.ts) of the npm package [`@miragon/team-topologies-schema-model`](https://www.npmjs.com/package/@miragon/team-topologies-schema-model).
- The [examples](/examples#team-topologies-an-online-shop): the online shop topology, as a file you can open.
