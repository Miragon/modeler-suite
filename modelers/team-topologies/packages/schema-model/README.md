# @miragon/team-topologies-schema-model

[![npm](https://img.shields.io/npm/v/@miragon/team-topologies-schema-model)](https://www.npmjs.com/package/@miragon/team-topologies-schema-model)
[![License: MIT](https://img.shields.io/github/license/Miragon/modeler-suite)](https://github.com/Miragon/modeler-suite/blob/main/modelers/team-topologies/LICENSE)

The **DOM-free core** of the [Team Topologies Modeler](../../README.md): the data model, the notation
specification, runtime validation, version migrations and deterministic JSON serialization for
[Team Topologies](https://teamtopologies.com/) diagrams.

Plain TypeScript with no DOM and no diagram-js, so it runs anywhere (browser, Node, a CLI). The
[renderer](../renderer), the web app and the VS Code extension build on it.

## Install

```bash
npm install @miragon/team-topologies-schema-model
```

## What's inside

- **Notation spec:** the team types and interaction modes with their official shapes, colours and
  strokes, as data.
- **Document model** `TtDocument`: `version`, `title`, `nodes`, `interactions`, `flows`,
  `annotations`.
- **Validation and migration:** `Topology.parse(text)` (Zod) upgrades older versions, then validates.
- **Deterministic serialization** for clean diffs and stable share URLs.
- **Factories**, and a complete example as the notation's `exampleText`.

## The document format

A diagram is a single JSON object. Interactions are **placed shapes** that overlap the teams they
relate to (spatial overlap, the Team Topologies convention); there is no source/target reference.
[`./interactions`](#the-teams-an-interaction-connects) reads the two teams from where a shape lies.

```jsonc
{
  "version": 3,
  "title": "Online shop team topology",
  "nodes": [
    {
      "id": "team_checkout",
      "type": "stream-aligned",
      "label": "Checkout & Payments",
      "position": { "x": 560, "y": 202 },
      "size": { "width": 240, "height": 96 },
    },
  ],
  "interactions": [
    {
      "id": "int_platform_checkout",
      "mode": "x-as-a-service",
      "position": { "x": 636, "y": 286 },
      "size": { "width": 88, "height": 78 },
    },
  ],
  "flows": [],
  "annotations": [
    {
      "id": "ann_checkout_split",
      "text": "Splits into two stream-aligned teams in Q3",
      "position": { "x": 560, "y": 110 },
      "size": { "width": 200, "height": 64 },
      "attachedTo": "team_checkout",
    },
  ],
}
```

| Field          | Type                 | Notes                                                                                                                              |
| -------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `version`      | `3`                  | `DOCUMENT_VERSION`; older versions are migrated up on parse.                                                                       |
| `title`        | `string`             | Diagram name.                                                                                                                      |
| `nodes`        | `TeamNode[]`         | A team: `type`, `label`, `position`, `size`, optional `description`/`fill`/`stroke`.                                               |
| `interactions` | `InteractionShape[]` | A placed interaction: `mode`, `position`, `size`, optional `label`/`fill`/`stroke`.                                                |
| `flows`        | `FlowShape[]`        | A flow-of-change band: `position`, `size`, optional `label`.                                                                       |
| `annotations`  | `TextAnnotation[]`   | A free-text note: `text`, `position`, `size`, optional `attachedTo` (a team/interaction/flow id). Left out of the JSON when empty. |

## Notation

The single source of truth for the visual notation. Shapes and colours follow the official
[Team-Shape-Templates](https://github.com/TeamTopologies/Team-Shape-Templates): every element is
distinguished by shape **and** colour, so diagrams survive colour-vision deficiency and greyscale
printing. Team shapes are **solid** (long-lived); interaction shapes are **dashed** (short-lived).
An interaction spec carries the templates' fill opacity (`opacity: 0.5`); the renderer premixes the
fill over white at that opacity and draws it opaque.

### Team types: `TEAM_TYPE_SPECS`

| `type`                  | Label                 | Shape                        | Fill / Stroke         |
| ----------------------- | --------------------- | ---------------------------- | --------------------- |
| `stream-aligned`        | Stream-aligned        | horizontal rounded rectangle | `#FFEDB8` / `#FFD966` |
| `enabling`              | Enabling              | vertical rounded rectangle   | `#DFBDCF` / `#D09CB7` |
| `complicated-subsystem` | Complicated Subsystem | octagon                      | `#FFC08B` / `#E88814` |
| `platform`              | Platform              | square-cornered rectangle    | `#B7CDF1` / `#6D9EEB` |

### Interaction modes: `INTERACTION_MODE_SPECS`

| `mode`           | Label          | Glyph                                 | Fill / Stroke         |
| ---------------- | -------------- | ------------------------------------- | --------------------- |
| `collaboration`  | Collaboration  | parallelogram                         | `#C6BEDF` / `#967EE2` |
| `x-as-a-service` | X-as-a-Service | triangle (points provider → consumer) | `#B4B4B4` / `#999696` |
| `facilitating`   | Facilitating   | circle                                | `#C9DFBE` / `#78996B` |

The **flow of change** is described separately by `FLOW_SPEC` (a left-to-right dashed band), and
text annotations by `ANNOTATION_SPEC` (default and minimum size; they are not part of the official
notation, so they carry no notation colours).

## Usage

```ts
import {
  Topology,
  createTeamNode,
  createInteractionShape,
} from "@miragon/team-topologies-schema-model";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

// Build a document with the factories (notation defaults applied automatically); it is read-only
const doc = {
  ...Topology.empty("Online shop").document,
  nodes: [createTeamNode("stream-aligned", { x: 560, y: 202 })],
  interactions: [createInteractionShape("x-as-a-service", { x: 636, y: 286 })],
};

// Serialize deterministically (sorted, rounded, version-stamped): diff- and URL-stable
const json = Topology.of(doc).text();

// Validate + migrate anything untrusted (file / URL / localStorage); throws on an invalid document
console.log(Topology.parse(json).document.title);

// A ready-made example topology
console.log(Topology.parse(teamTopologiesNotation.exampleText).document.title);
```

### API surface

| Export                                                                                                   | Purpose                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Topology` (`Topology.of(document)`, `Topology.parse(text)`, `Topology.empty(title)`)                    | The diagram with what it can do: its text (`text(pretty)`), its id problems (`idProblems()`), its teams by type, the teams an interaction relates, a changed copy. `parse` validates **and migrates** a text and throws on an invalid one; a blank text is an empty diagram. |
| `TtDocument`, `TeamNode`, `InteractionShape`, `FlowShape`, `TextAnnotation`, `Position`, `Size`          | The document model types, read-only.                                                                                                                                                                                                                                         |
| `TeamType`, `InteractionMode`, `TEAM_TYPES`, `INTERACTION_MODES`                                         | The notation's discriminator unions + their value lists.                                                                                                                                                                                                                     |
| `TEAM_TYPE_SPECS`, `INTERACTION_MODE_SPECS`, `FLOW_SPEC`, `ANNOTATION_SPEC`, `dashArray()`               | The visual notation spec (shapes, colours, strokes) as data.                                                                                                                                                                                                                 |
| `documentSchema`, `teamNodeSchema`, `interactionSchema`, `flowSchema`, `annotationSchema`                | Zod schemas for each shape.                                                                                                                                                                                                                                                  |
| `MAX_NESTING_DEPTH`                                                                                      | The nesting limit a validation enforces; its issues reach a host as `teamTopologiesNotation.findings(text)`.                                                                                                                                                                 |
| `canonicalize()`                                                                                         | The canonical copy `Topology.text()` serializes (sorted, rounded, fixed key order).                                                                                                                                                                                          |
| `foreignFields()`, `withForeignFields()`, `DOCUMENT_FIELDS`, `TEAM_NODE_FIELDS`, …                       | The fields a document carries beyond the known ones.                                                                                                                                                                                                                         |
| `DIAGRAM_ROOT_ID`, `associationId()`                                                                     | The id rules (unique, not reserved); `Topology.idProblems()` lists the breaks.                                                                                                                                                                                               |
| `createTeamNode()`, `createInteractionShape()`, `createFlowShape()`, `createTextAnnotation()`, `newId()` | Factories with notation defaults + id generation.                                                                                                                                                                                                                            |
| `DOCUMENT_VERSION`                                                                                       | The current document version (`3`).                                                                                                                                                                                                                                          |

### The notation, for a host without a canvas

`@miragon/team-topologies-schema-model/notation` exports `teamTopologiesNotation`, the
`NotationDescriptor` of [`@miragon/modeler-api`](../../../../packages/api/README.md#the-notation-descriptor)
that Confluence, the VS Code extension and agents read instead of the renderer: its names, the
`.tt` and `.ttm.json` suffixes, the themes the canvas draws in (light only), the example and
`withExampleInserted`, `newModelText(title)` (the text of a new, empty diagram, its title on one line), the three-way merge of two edits (the title and every other
field one by one, teams, interactions, flows and annotations by id; a conflict throws a
`MergeConflictError`), the findings with their codes and ranges (errors where the text is no valid
diagram, warnings where an annotation's connector is dropped) and the outline (the teams by type,
each interaction with the teams it connects).

```ts
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

teamTopologiesNotation.findings(text); // [{ code: "team-type-unknown", severity: "error", line, column, … }]
teamTopologiesNotation.merge(lastSynced, external, draft); // the merged .tt text
```

The codes of the findings: `json-unreadable`, `document-unreadable`, `nesting-outside-limits`,
`field-missing`, `team-type-unknown`, `interaction-mode-unknown`, `colour-unreadable`,
`value-unreadable`, `id-duplicate`, `id-reserved` (errors), `annotation-target-not-found` and
`annotation-target-not-allowed` (warnings).

### The teams an interaction connects

`@miragon/team-topologies-schema-model/interactions` reads them from the geometry. It takes any
parsed JSON and loads neither zod nor nanoid:

```ts
import { interactionEnds } from "@miragon/team-topologies-schema-model/interactions";

interactionEnds(JSON.parse(text));
// [{ id: "int_platform_checkout", seating: "seated", between: ["team_checkout", "team_platform"],
//    arrangement: "stacked", provider: "team_platform", overlaps: ["team_checkout", "team_platform"], … }]
```

| `seating`    | Where the interaction lies                                                                                          | `between` |
| ------------ | ------------------------------------------------------------------------------------------------------------------- | --------- |
| `seated`     | It overlaps two teams. A team drawn around another one it overlaps, such as a platform grouping, does not count.    | both      |
| `corridor`   | It overlaps none and lies in the gap between two teams that face each other; the narrower gap where it lies in two. | both      |
| `unresolved` | Anywhere else: on one team, on three or more, or in no gap.                                                         | not set   |

`between` names the upper or the left team first. An X-as-a-Service between stacked teams has the
lower one as its `provider`, because the triangle points up. `Topology.partiesOf()`, the outline and
the `tt-format` skill's checker follow the same rule.

A platform under a stack of stream-aligned teams, drawn as lanes, serves every lane of the stack through
the one triangle in the lowest. `lanesStackedAbove` names the others, the nearest first:

```ts
import { lanesStackedAbove } from "@miragon/team-topologies-schema-model/interactions";

lanesStackedAbove(JSON.parse(text));
// [{ id: "int_platform_payments", provider: "team_platform", consumer: "team_payments",
//    lanes: ["team_booking", "team_onboarding"], … }]
```

A lane belongs to the stack when it ends at most 60 px (`MAX_LANE_GAP`) above the one below it, overlaps that lane and the
platform horizontally, and no other team lies between the two lanes, except one drawn around both. A lane
with a triangle of its own from that platform is not named again. A file of thousands of platforms over
thousands of lanes is followed up to a limit, and only the lanes found up to there are named.
`Topology.lanesServedAbove()`, the outline and the checker follow this rule too.

## Determinism & migrations

- **Determinism:** `Topology.text()` runs `canonicalize()` first: arrays are sorted by `id`,
  coordinates are rounded to two decimals, optional fields with no value are dropped, and keys are
  written in a fixed order. The same logical diagram always produces byte-identical JSON, which is
  what makes Git diffs small and share URLs stable. The pretty form (the default) is the file on
  disk and ends with a line break; the compact form (`text(false)`) has none.
- **Unknown fields** (e.g. a vendor's `"x-vendor"`) pass `Topology.parse()` untouched and are
  written after the known fields, sorted by name, so another tool's data survives a save. Objects
  and arrays nest at most 100 levels (`MAX_NESTING_DEPTH`); deeper documents are refused with an
  issue at each first too-deep level (at most 100).
- **Ids:** `Topology.parse()` rejects ids that would collide on the canvas: duplicates, `tt-root`
  (`DIAGRAM_ROOT_ID`), `__implicitroot…`, `assoc_<annotation id>` (`associationId()`) and built-in
  object property names (`constructor`, `__proto__`, …). `Topology.idProblems()` lists them.
- **Migrations:** `1 → 2` drops the legacy `showFlowOfChange` flag and interactions without
  geometry (from version 2 on, such an interaction is refused instead); `2 → 3` adds an empty
  `annotations` list, which is not written back. Issue paths count in the input.

## Development

This package is part of the [Team Topologies Modeler](../../README.md) in the
[Miragon modeler suite](https://github.com/Miragon/modeler-suite) and is normally consumed from
source. From the suite's root:

```bash
npm run build -w @miragon/team-topologies-schema-model   # tsup → dist/ (publish build)
npm run team-topologies test                             # Vitest unit tests
npm run team-topologies typecheck                        # tsc, compiled WITHOUT the DOM lib
```

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture.

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

[MIT](../../LICENSE).
